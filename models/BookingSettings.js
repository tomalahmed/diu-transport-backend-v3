const mongoose = require('mongoose');
const { DEFAULT_NO_SHOW_FINE_TK } = require('../config/booking');

const bookingSettingsSchema = new mongoose.Schema(
  {
    noShowFineTk: { type: Number, default: DEFAULT_NO_SHOW_FINE_TK },
  },
  { timestamps: true },
);

bookingSettingsSchema.statics.getOrCreate = async function getOrCreate() {
  let settings = await this.findOne();
  if (!settings) {
    settings = await this.create({ noShowFineTk: DEFAULT_NO_SHOW_FINE_TK });
  }
  return settings;
};

bookingSettingsSchema.statics.getNoShowFineAmount = async function getNoShowFineAmount() {
  const settings = await this.getOrCreate();
  return settings.noShowFineTk ?? DEFAULT_NO_SHOW_FINE_TK;
};

module.exports = mongoose.model('BookingSettings', bookingSettingsSchema);
