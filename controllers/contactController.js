const Contact = require('../models/Contact');

async function submitContact(req, res) {
  try {
    const { name, email, studentId, subject, message } = req.body;

    if (!name || !email || !subject || !message) {
      return res.status(400).json({ message: 'Name, email, subject, and message are required' });
    }

    const contact = await Contact.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      studentId: studentId?.trim() || '',
      subject,
      message: message.trim(),
    });

    res.status(201).json({
      message: 'Your message has been sent successfully',
      id: contact._id.toString(),
    });
  } catch (error) {
    console.error('submitContact error:', error);
    res.status(500).json({ message: 'Failed to submit contact form' });
  }
}

async function getContacts(req, res) {
  try {
    const contacts = await Contact.find().sort({ createdAt: -1 }).lean();
    res.json(
      contacts.map((contact) => ({
        id: contact._id.toString(),
        name: contact.name,
        email: contact.email,
        studentId: contact.studentId,
        subject: contact.subject,
        message: contact.message,
        status: contact.status,
        createdAt: contact.createdAt.toISOString(),
      })),
    );
  } catch (error) {
    console.error('getContacts error:', error);
    res.status(500).json({ message: 'Failed to fetch contact messages' });
  }
}

module.exports = { submitContact, getContacts };
