const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide full name'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Please provide an email address'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address']
    },
    password: {
      type: String,
      required: [
        function () {
          return this.authProvider !== 'google';
        },
        'Please provide a password'
      ],
      minlength: 6,
      select: false
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local'
    },
    googleId: {
      type: String,
      default: null,
      index: true
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    role: {
      type: String,
      enum: ['customer', 'student', 'admin'],
      default: 'customer'
    },
    address: {
      street: { type: String, default: '' },
      city: { type: String, default: 'Kamareddy' },
      state: { type: String, default: 'Telangana' },
      pincode: { type: String, default: '503111' }
    },
    isActive: {
      type: Boolean,
      default: true
    },
    ageConsentAcceptedAt: {
      type: Date,
      default: null
    },
    termsAcceptedAt: {
      type: Date,
      default: null
    },
    marketingOptIn: {
      type: Boolean,
      default: false
    },
    emailOptOut: {
      type: Boolean,
      default: false
    },
    resetPasswordTokenHash: {
      type: String,
      default: null,
      select: false
    },
    resetPasswordExpiresAt: {
      type: Date,
      default: null,
      select: false
    }
  },
  {
    timestamps: true
  }
);

// Hash password before saving
UserSchema.pre('save', async function () {
  if (!this.password || !this.isModified('password')) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare entered password with hashed password
UserSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password) return false;
  return await bcrypt.compare(enteredPassword, this.password);
};

UserSchema.index({ phone: 1 });
UserSchema.index({ role: 1 });

module.exports = mongoose.model('User', UserSchema);
