const BookingSettings = require('../models/BookingSettings');
const { DEFAULT_NO_SHOW_FINE_TK } = require('../config/booking');

function formatSettings(settings) {
  return {
    id: String(settings._id),
    noShowFineTk: settings.noShowFineTk ?? DEFAULT_NO_SHOW_FINE_TK,
    updatedAt: settings.updatedAt,
  };
}

async function getBookingSettings(req, res) {
  try {
    const settings = await BookingSettings.getOrCreate();
    res.json(formatSettings(settings));
  } catch (error) {
    console.error('getBookingSettings error:', error);
    res.status(500).json({ message: 'Failed to fetch booking settings' });
  }
}

async function updateBookingSettings(req, res) {
  try {
    const { noShowFineTk } = req.body;

    if (noShowFineTk == null || Number.isNaN(Number(noShowFineTk))) {
      return res.status(400).json({ message: 'noShowFineTk is required' });
    }

    const amount = Number(noShowFineTk);
    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ message: 'noShowFineTk must be a non-negative number' });
    }

    const settings = await BookingSettings.getOrCreate();
    settings.noShowFineTk = amount;
    await settings.save();

    res.json(formatSettings(settings));
  } catch (error) {
    console.error('updateBookingSettings error:', error);
    res.status(500).json({ message: 'Failed to update booking settings' });
  }
}

module.exports = {
  getBookingSettings,
  updateBookingSettings,
};
