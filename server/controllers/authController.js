
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Board = require('../models/Board');

// Generate JWT token
const generateToken = (id) => {
  return jwt.sign(
    { id },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
};

// @desc    Register a new user & create default board
// @route   POST /api/auth/register
const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // Validate input
    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        message: 'Name, email, and password are required'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check existing user
    const existingUser = await User.exists({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: 'Email is already registered'
      });
    }

    // Create user
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password
    });

    // Create default board
    const defaultBoard = await Board.create({
      title: `${user.name}'s Project Board`,
      owner: user._id,
      members: [
        {
          user: user._id,
          role: 'admin'
        }
      ]
    });

    // Generate token
    const token = generateToken(user._id);

    return res.status(201).json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar
      },
      defaultBoardId: defaultBoard._id
    });

  } catch (error) {
    console.error('Registration error:', error);

    // Handle duplicate email race condition
    if (error.code === 11000) {
      return res.status(409).json({
        message: 'Email is already registered'
      });
    }

    return res.status(500).json({
      message: 'Server error during registration'
    });
  }
};


// @desc    Authenticate user & return JWT
// @route   POST /api/auth/login
const loginUser = async (req, res) => {
  try {
    console.time('TOTAL LOGIN');

    const { email, password } = req.body;

    // Validate input
    if (!email?.trim() || !password) {
      return res.status(400).json({
        message: 'Email and password are required'
      });
    }

    // Find user
    console.time('USER QUERY');

    const user = await User.findOne({
      email: email.trim().toLowerCase()
    }).select('+password');

    console.timeEnd('USER QUERY');

    if (!user) {
      return res.status(401).json({
        message: 'Invalid email or password'
      });
    }

    // Verify password
    console.time('BCRYPT COMPARE');

    const isMatch = await user.matchPassword(password);

    console.timeEnd('BCRYPT COMPARE');

    if (!isMatch) {
      return res.status(401).json({
        message: 'Invalid email or password'
      });
    }

    // Find user's latest board
    console.time('BOARD QUERY');

    const board = await Board.findOne({
      'members.user': user._id
    })
      .sort({ createdAt: -1 })
      .select('_id')
      .lean();

    console.timeEnd('BOARD QUERY');

    // Generate token
    const token = generateToken(user._id);

    console.timeEnd('TOTAL LOGIN');

    return res.status(200).json({
      token,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar
      },
      defaultBoardId: board?._id || null
    });

  } catch (error) {
    console.error('Login error:', error);

    return res.status(500).json({
      message: 'Server error during login'
    });
  }
};


// @desc    Get current logged-in user
// @route   GET /api/auth/me
const getMe = async (req, res) => {
  return res.status(200).json({
    user: req.user
  });
};


module.exports = {
  registerUser,
  loginUser,
  getMe
};
