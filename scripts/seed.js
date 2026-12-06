require('dotenv').config();

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const Route = require('../models/Route');
const Bus = require('../models/Bus');
const Schedule = require('../models/Schedule');
const ScheduleBlock = require('../models/ScheduleBlock');
const User = require('../models/User');
const Trip = require('../models/Trip');
const SeatBooking = require('../models/SeatBooking');
const BookingSettings = require('../models/BookingSettings');
const {
  DEFAULT_TOTAL_SEATS,
  DEFAULT_TEACHER_SEAT_COUNT,
  DEFAULT_NO_SHOW_FINE_TK,
} = require('../config/booking');

const scheduleBlocksSeed = [
  { routeId: 'route-1', routeLabel: 'Route 1', dayType: 'weekday', startTime: '7:00 AM', endTime: '9:00 PM', frequency: '20 mins', totalTrips: 42, busesRequired: 6 },
  { routeId: 'route-2', routeLabel: 'Route 2', dayType: 'weekday', startTime: '7:00 AM', endTime: '9:00 PM', frequency: '15 mins', totalTrips: 56, busesRequired: 7 },
  { routeId: 'route-3', routeLabel: 'Route 3', dayType: 'weekday', startTime: '7:00 AM', endTime: '9:00 PM', frequency: '25 mins', totalTrips: 33, busesRequired: 5 },
  { routeId: 'route-4', routeLabel: 'Route 4', dayType: 'weekday', startTime: '7:00 AM', endTime: '9:00 PM', frequency: '30 mins', totalTrips: 28, busesRequired: 4 },
  { routeId: 'route-1', routeLabel: 'Route 1', dayType: 'weekend', startTime: '8:00 AM', endTime: '8:00 PM', frequency: '30 mins', totalTrips: 24, busesRequired: 4 },
  { routeId: 'route-2', routeLabel: 'Route 2', dayType: 'weekend', startTime: '8:00 AM', endTime: '8:00 PM', frequency: '25 mins', totalTrips: 28, busesRequired: 5 },
];

const usersSeed = [
  { name: 'Ahmed Rahman', email: 'ahmed@diu.edu.bd', studentId: '201-15-12345', phone: '+880 1711-123456', role: 'student', password: 'student123' },
  { name: 'Fatima Khan', email: 'fatima@diu.edu.bd', studentId: '201-15-12346', phone: '+880 1711-123457', role: 'student', password: 'student123' },
  { name: 'Mohammad Ali', email: 'ali@diu.edu.bd', studentId: 'DRV-001', phone: '+880 1711-123458', role: 'driver', password: 'driver123' },
  { name: 'Nadia Islam', email: 'nadia@diu.edu.bd', studentId: '201-15-12347', phone: '+880 1711-123460', role: 'student', password: 'student123' },
  { name: 'Dr. Karim Hossain', email: 'teacher@diu.edu.bd', studentId: 'TCH-001', phone: '+880 1711-123461', role: 'teacher', password: 'teacher123' },
];

const routesSeed = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../data/routes.seed.json'), 'utf8'),
);
const schedulesSeed = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../data/schedules.seed.json'), 'utf8'),
);

const busesSeed = [
  {
    busId: 'BUS-001',
    model: 'Volvo B11R',
    capacity: 50,
    status: 'active',
    assignedRouteId: 'route-1',
    assignedRouteLabel: 'Route 1',
    registrationNumber: 'DHA-GA-1234',
    lastMaintenance: '2026-04-15',
    routeLabel: 'Route 1: Ashulia → Dhanmondi',
    currentLocation: 'Near Gabtoli',
    nextStop: 'Kalyanpur',
    eta: '5 mins',
    passengers: 42,
    coordinates: { lat: 23.8103, lng: 90.3555 },
  },
  {
    busId: 'BUS-002',
    model: 'Mercedes-Benz O500',
    capacity: 50,
    status: 'active',
    assignedRouteId: 'route-2',
    assignedRouteLabel: 'Route 2',
    registrationNumber: 'DHA-GA-1235',
    lastMaintenance: '2026-04-10',
    routeLabel: 'Route 2: Ashulia → Uttara',
    currentLocation: 'Abdullahpur',
    nextStop: 'Azampur',
    eta: '3 mins',
    passengers: 38,
    coordinates: { lat: 23.8694, lng: 90.3967 },
  },
  {
    busId: 'BUS-003',
    model: 'Ashok Leyland',
    capacity: 45,
    status: 'active',
    assignedRouteId: 'route-3',
    assignedRouteLabel: 'Route 3',
    registrationNumber: 'DHA-GA-1236',
    lastMaintenance: '2026-04-20',
    routeLabel: 'Route 3: Ashulia → Mirpur',
    currentLocation: 'Mirpur-12',
    nextStop: 'Mirpur-10',
    eta: '7 mins',
    passengers: 35,
    coordinates: { lat: 23.8223, lng: 90.3654 },
  },
  {
    busId: 'BUS-004',
    model: 'Volvo B11R',
    capacity: 50,
    status: 'active',
    assignedRouteId: 'route-1',
    assignedRouteLabel: 'Route 1',
    registrationNumber: 'DHA-GA-1237',
    lastMaintenance: '2026-04-05',
    routeLabel: 'Route 1: Dhanmondi → Ashulia',
    currentLocation: 'Shyamoli',
    nextStop: 'Kalyanpur',
    eta: '6 mins',
    passengers: 28,
    coordinates: { lat: 23.7685, lng: 90.3691 },
  },
  {
    busId: 'BUS-005',
    model: 'Scania K360',
    capacity: 48,
    status: 'maintenance',
    assignedRouteId: 'route-2',
    assignedRouteLabel: 'Route 2',
    registrationNumber: 'DHA-GA-1238',
    lastMaintenance: '2026-05-01',
  },
  {
    busId: 'BUS-006',
    model: "MAN Lion's Coach",
    capacity: 50,
    status: 'active',
    assignedRouteId: 'route-4',
    assignedRouteLabel: 'Route 4',
    registrationNumber: 'DHA-GA-1239',
    lastMaintenance: '2026-04-18',
  },
];

function mapRouteStops(stopNames) {
  return stopNames.map((name, index) => ({
    name,
    order: index + 1,
  }));
}

async function dropCollectionIfExists(name) {
  try {
    await mongoose.connection.dropCollection(name);
  } catch (error) {
    if (error.codeName !== 'NamespaceNotFound') {
      throw error;
    }
  }
}

async function seed() {
  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/diu-transport';

  await mongoose.connect(uri);
  console.log(`Connected to MongoDB (${mongoose.connection.name})`);

  await Promise.all([
    dropCollectionIfExists('routes'),
    dropCollectionIfExists('buses'),
    dropCollectionIfExists('schedules'),
    dropCollectionIfExists('scheduleblocks'),
    dropCollectionIfExists('users'),
    dropCollectionIfExists('trips'),
    dropCollectionIfExists('seatbookings'),
    dropCollectionIfExists('fines'),
    dropCollectionIfExists('bookingsettings'),
  ]);
  console.log('Cleared existing collections');

  const routes = routesSeed.map((route) => ({
    ...route,
    stops: mapRouteStops(route.stops),
  }));
  await Route.insertMany(routes);
  console.log(`Inserted ${routes.length} routes`);

  const buses = busesSeed.map((bus) => ({
    ...bus,
    lastMaintenance: new Date(bus.lastMaintenance),
  }));
  await Bus.insertMany(buses);
  console.log(`Inserted ${buses.length} buses`);

  const scheduleDocs = [
    ...schedulesSeed.weekday.map((entry) => ({ ...entry, dayType: 'weekday' })),
    ...schedulesSeed.weekend.map((entry) => ({ ...entry, dayType: 'weekend' })),
  ];
  await Schedule.insertMany(scheduleDocs);
  console.log(`Inserted ${scheduleDocs.length} schedules`);

  await ScheduleBlock.insertMany(scheduleBlocksSeed);
  console.log(`Inserted ${scheduleBlocksSeed.length} schedule blocks`);

  const adminEmail = process.env.ADMIN_EMAIL || 'admin@diu.edu.bd';
  const adminPassword = process.env.ADMIN_PASSWORD || 'demo123';
  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await User.create({
    email: adminEmail,
    passwordHash,
    name: 'DIU Transport Admin',
    role: 'admin',
    studentId: 'ADM-001',
    phone: '+880 1711-123459',
    status: 'active',
    emailVerified: true,
  });
  console.log(`Created admin user: ${adminEmail}`);

  for (const user of usersSeed) {
    await User.create({
      name: user.name,
      email: user.email,
      passwordHash: await bcrypt.hash(user.password, 10),
      studentId: user.studentId,
      phone: user.phone,
      role: user.role,
      status: 'active',
      emailVerified: true,
    });
  }
  console.log(`Created ${usersSeed.length} sample users`);

  await BookingSettings.create({ noShowFineTk: DEFAULT_NO_SHOW_FINE_TK });
  console.log(`Created BookingSettings (noShowFineTk: ${DEFAULT_NO_SHOW_FINE_TK})`);

  const now = Date.now();
  const tripA = await Trip.create({
    busId: 'BUS-001',
    routeId: 'route-1',
    routeLabel: 'Route 1: Ashulia → Dhanmondi',
    direction: 'outbound',
    departureAt: new Date(now + 45 * 60 * 1000),
    status: 'scheduled',
    totalSeats: DEFAULT_TOTAL_SEATS,
    teacherSeatCount: DEFAULT_TEACHER_SEAT_COUNT,
  });

  const tripB = await Trip.create({
    busId: 'BUS-004',
    routeId: 'route-1',
    routeLabel: 'Route 1: Dhanmondi → Ashulia',
    direction: 'return',
    departureAt: new Date(now + 2 * 60 * 60 * 1000),
    status: 'scheduled',
    totalSeats: DEFAULT_TOTAL_SEATS,
    teacherSeatCount: DEFAULT_TEACHER_SEAT_COUNT,
  });
  console.log(`Created demo trips: ${tripA._id} (outbound BUS-001), ${tripB._id} (return BUS-004)`);

  const studentAhmed = await User.findOne({ email: 'ahmed@diu.edu.bd' });
  const studentFatima = await User.findOne({ email: 'fatima@diu.edu.bd' });

  if (studentAhmed && studentFatima) {
    await SeatBooking.insertMany([
      {
        tripId: tripA._id,
        userId: studentAhmed._id,
        userName: studentAhmed.name,
        userRole: 'student',
        seatNo: 12,
        status: 'booked',
      },
      {
        tripId: tripA._id,
        userId: studentFatima._id,
        userName: studentFatima.name,
        userRole: 'student',
        seatNo: 13,
        status: 'booked',
      },
    ]);
    console.log('Pre-booked seats 12–13 on Trip A for demo students');
  }

  console.log('Seed completed successfully');
  await mongoose.disconnect();
}

seed().catch(async (error) => {
  console.error('Seed failed:', error);
  await mongoose.disconnect();
  process.exit(1);
});
