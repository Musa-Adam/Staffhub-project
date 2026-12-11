const mongoose = require('mongoose');
const { Schema } = mongoose;

module.exports = mongoose.model('Asset', new Schema(
  {
    assetTag:    { type: String, required: true, trim: true, uppercase: true, unique: true },
    name:        { type: String, required: true, trim: true },
    category:    { type: String, required: true, trim: true },
    serialNumber:{ type: String, trim: true },
    status:      { type: String, enum: ['available', 'assigned', 'maintenance', 'retired'], default: 'available' },
    assignedTo:  { type: Schema.Types.ObjectId, ref: 'Employee', default: null },
    assignedAt:  Date,
    returnedAt:  Date,
    notes:       { type: String, trim: true, maxlength: 500 }
  },
  { timestamps: true }
));
