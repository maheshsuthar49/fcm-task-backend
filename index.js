const { json } = require('body-parser');
const express = require('express');
const admin = require('firebase-admin');
const cron = require('node-cron');

const app = express();

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);

admin.initializeApp(
    {
        credential: admin.credential.cert(serviceAccount)
    }
);

const db = admin.firestore();
cron.schedule('* * * * *', async () => {
    console.log("Checking task in FireStore...");
    const now = new Date();

    try {
        const taskRef = db.collection('tasks');

        const snapshot = await taskRef.where('isNotified', '==', false).where('date', '<=', now).get();

        if (snapshot.empty) {
            console.log("Dont have a task");
            return;
        }

        snapshot.forEach(async (doc) => {
            const task = doc.data();
            const creatorId = task.creator;

            const userDoc = await db.collection('users').doc(creatorId).get();
            if (!userDoc.exists) return;

            const fcmToken = userDoc.data().fcmToken;

            if (fcmToken) {
                const message = {
                    notification: {
                        title: `Task Reminder: ${task.title}`,
                        body: task.description,
                    },
                    token: fcmToken,
                };

                await admin.messaging().send(message);
                console.log(`Notification sent for task: ${task.title}`);

                await taskRef.doc(doc.id).update({isNotified: true});
            }
        });
    }catch (error){
        console.error("Cron job err:",error);
    }
});

app.get('/',(req, res) => {
    res.send("Fcm token cron is alive and runing");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, ()=> {
    console.log(`Server runing on port: ${PORT} `);
});