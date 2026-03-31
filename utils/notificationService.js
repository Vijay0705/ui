const admin = require('firebase-admin');

/**
 * 📢 SEND TO TOPIC (Broadcast)
 * Used for Announcements.
 */
exports.sendToTopic = async (topic, title, body, data = {}) => {
  try {
    const message = {
      notification: { title, body },
      data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
      topic: topic,
    };

    const response = await admin.messaging().send(message);
    console.log('Successfully sent message to topic:', response);
    return response;
  } catch (err) {
    console.error('Error sending topic notification:', err);
    return null;
  }
};

/**
 * 🎯 SEND TO TOKEN (Targeted)
 * Used for Canteen orders.
 */
exports.sendToToken = async (token, title, body, data = {}) => {
  if (!token) return null;
  try {
    const message = {
      notification: { title, body },
      data: { ...data, click_action: 'FLUTTER_NOTIFICATION_CLICK' },
      token: token,
    };

    const response = await admin.messaging().send(message);
    console.log('Successfully sent message to token:', response);
    return response;
  } catch (err) {
    console.error('Error sending token notification:', err);
    return null;
  }
};
