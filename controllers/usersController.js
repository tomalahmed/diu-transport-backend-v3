const bcrypt = require('bcryptjs');
const User = require('../models/User');

function formatUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    studentId: user.studentId || '',
    phone: user.phone || '',
    role: user.role,
    status: user.status,
    registeredDate: user.createdAt.toISOString().split('T')[0],
  };
}

async function getUsers(req, res) {
  try {
    const users = await User.find().sort({ createdAt: -1 }).lean();
    res.json(users.map(formatUser));
  } catch (error) {
    console.error('getUsers error:', error);
    res.status(500).json({ message: 'Failed to fetch users' });
  }
}

async function createUser(req, res) {
  try {
    const { name, email, password, studentId, phone, role, status } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    if (role === 'driver') {
      return res.status(400).json({
        message: 'Driver accounts cannot be created; there is no driver login portal yet',
      });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ message: 'Email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email: email.toLowerCase().trim(),
      passwordHash,
      studentId: studentId || '',
      phone: phone || '',
      role: role || 'student',
      status: status || 'active',
    });

    res.status(201).json(formatUser(user));
  } catch (error) {
    console.error('createUser error:', error);
    res.status(500).json({ message: 'Failed to create user' });
  }
}

async function updateUser(req, res) {
  try {
    const updates = { ...req.body };

    if (updates.email) {
      updates.email = updates.email.toLowerCase().trim();
    }

    if (updates.password) {
      updates.passwordHash = await bcrypt.hash(updates.password, 10);
      delete updates.password;
    }

    delete updates.id;
    delete updates.registeredDate;

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      returnDocument: 'after',
      runValidators: true,
    });

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json(formatUser(user));
  } catch (error) {
    console.error('updateUser error:', error);
    res.status(500).json({ message: 'Failed to update user' });
  }
}

async function deleteUser(req, res) {
  try {
    if (req.user.id === req.params.id) {
      return res.status(400).json({ message: 'You cannot delete your own account' });
    }

    const user = await User.findByIdAndDelete(req.params.id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: 'User deleted' });
  } catch (error) {
    console.error('deleteUser error:', error);
    res.status(500).json({ message: 'Failed to delete user' });
  }
}

module.exports = { getUsers, createUser, updateUser, deleteUser };
