// Run once:  npm run seed   (wipes users, domains, tasks and creates demo data)
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Domain = require('./models/Domain');
const Task = require('./models/Task');
const Setting = require('./models/Setting');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([User.deleteMany(), Domain.deleteMany(), Task.deleteMany()]);
  const [web, data] = await Domain.create([
    { name: 'Full Stack Development', description: 'MERN, REST APIs, deployment' },
    { name: 'Data Analytics', description: 'SQL, Python, dashboards' },
  ]);
  const admin = await User.create({ name: 'Admin', email: 'admin@ats.com', password: 'admin123', role: 'admin' });
  const trainer = await User.create({ name: 'Anita Menon', email: 'trainer@ats.com', password: 'trainer123', role: 'trainer', domain: web._id });
  const trainees = await User.create([
    { name: 'Rahul Nair', email: 'rahul@ats.com', password: 'trainee123', role: 'trainee', domain: web._id, trainer: trainer._id },
    { name: 'Fathima S', email: 'fathima@ats.com', password: 'trainee123', role: 'trainee', domain: web._id, trainer: trainer._id },
    { name: 'Arjun K', email: 'arjun@ats.com', password: 'trainee123', role: 'trainee', domain: data._id, trainer: trainer._id },
  ]);
  await Task.create({ title: 'Build a REST API', description: 'Create a CRUD API with Express and MongoDB. Upload the project zip and a short report.', domain: web._id, assignedBy: trainer._id, assignedTo: trainees.slice(0, 2).map((t) => t._id), mode: 'batch', maxScore: 100, dueDate: new Date(Date.now() + 7 * 864e5) });
  await Setting.findOneAndUpdate({ key: 'platform' }, { key: 'platform' }, { upsert: true });
  console.log('Seeded. Logins:\n  admin@ats.com / admin123\n  trainer@ats.com / trainer123\n  rahul@ats.com / trainee123');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
