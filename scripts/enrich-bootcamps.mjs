// Adds topics, technologies and eligibility to existing demo bootcamps (only if empty).
// Usage: node scripts/enrich-bootcamps.mjs
import fs from "fs";
import path from "path";
import mongoose from "mongoose";

function loadEnv() {
  if (process.env.MONGODB_URI) return;
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}
loadEnv();

const DETAILS = [
  {
    slug: "full-stack-web-development",
    topics: ["HTML, CSS & responsive layout", "JavaScript essentials", "React interfaces", "Node.js & Express APIs", "MongoDB data modelling", "Capstone project"],
    technologies: ["HTML", "CSS", "JavaScript", "React", "Node.js", "MongoDB"],
    eligibility: "Basic computer literacy. No prior coding experience required.",
  },
  {
    slug: "mobile-app-development",
    topics: ["React Native basics", "Mobile UI patterns", "Navigation & state", "Connecting APIs", "Building & testing apps", "Publishing your app"],
    technologies: ["React Native", "JavaScript", "Expo", "REST APIs"],
    eligibility: "Basic programming knowledge is helpful.",
  },
  {
    slug: "data-science-ai",
    topics: ["Python fundamentals", "Data cleaning & analysis", "Statistics essentials", "Intro to machine learning", "Visualising insights", "Capstone analysis"],
    technologies: ["Python", "Pandas", "NumPy", "Matplotlib", "scikit-learn"],
    eligibility: "Basic maths and computer skills.",
  },
  {
    slug: "graphic-design",
    topics: ["Design principles", "Typography", "Colour & layout", "Brand identity", "Design tools", "Portfolio project"],
    technologies: ["Figma", "Canva", "Adobe Express"],
    eligibility: "Creative interest and basic computer skills.",
  },
];

async function main() {
  if (!process.env.MONGODB_URI) { console.error("MONGODB_URI is required"); process.exit(1); }
  await mongoose.connect(process.env.MONGODB_URI);
  const col = mongoose.connection.db.collection("bootcamps");
  for (const d of DETAILS) {
    const doc = await col.findOne({ slug: d.slug });
    if (!doc) continue;
    const update = {};
    if (!doc.topics?.length) update.topics = d.topics;
    if (!doc.technologies?.length) update.technologies = d.technologies;
    if (!doc.eligibility) update.eligibility = d.eligibility;
    if (Object.keys(update).length) {
      await col.updateOne({ _id: doc._id }, { $set: { ...update, updatedAt: new Date() } });
      console.log("Updated", d.slug);
    } else console.log("Already complete", d.slug);
  }
  await mongoose.disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
