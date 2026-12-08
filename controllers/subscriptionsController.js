const ArrivalSubscription = require('../models/ArrivalSubscription');

function formatSubscription(subscription) {
  return {
    id: subscription._id.toString(),
    busId: subscription.busId,
    stopName: subscription.stopName,
    notified: subscription.notified,
    createdAt: subscription.createdAt.toISOString(),
  };
}

async function getMySubscriptions(req, res) {
  try {
    const subscriptions = await ArrivalSubscription.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    res.json(subscriptions.map(formatSubscription));
  } catch (error) {
    console.error('getMySubscriptions error:', error);
    res.status(500).json({ message: 'Failed to fetch subscriptions' });
  }
}

async function createSubscription(req, res) {
  try {
    const { busId, stopName } = req.body;

    if (!busId || !stopName) {
      return res.status(400).json({ message: 'Bus ID and stop name are required' });
    }

    const subscription = await ArrivalSubscription.findOneAndUpdate(
      { userId: req.user.id, busId, stopName },
      { notified: false },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
    );

    res.status(201).json(formatSubscription(subscription));
  } catch (error) {
    console.error('createSubscription error:', error);
    res.status(500).json({ message: 'Failed to create subscription' });
  }
}

async function deleteSubscription(req, res) {
  try {
    const subscription = await ArrivalSubscription.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id,
    });

    if (!subscription) {
      return res.status(404).json({ message: 'Subscription not found' });
    }

    res.json({ message: 'Subscription removed' });
  } catch (error) {
    console.error('deleteSubscription error:', error);
    res.status(500).json({ message: 'Failed to delete subscription' });
  }
}

module.exports = { getMySubscriptions, createSubscription, deleteSubscription };
