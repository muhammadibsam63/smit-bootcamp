import { connectDB } from "@/lib/db";
import { Bootcamp } from "@/lib/models/Academic";

/** The single canonical program for this platform. */
export const BOOTCAMP_SLUG = "blockchain-8-0";
export const BOOTCAMP_NAME = "Blockchain 8.0";
export const BOOTCAMP_TAGLINE = "Learn · Build · Innovate";

export const BOOTCAMP_DEFAULTS = {
  name: BOOTCAMP_NAME,
  slug: BOOTCAMP_SLUG,
  tagline: BOOTCAMP_TAGLINE,
  description:
    "Blockchain 8.0 is a practical program that takes learners from blockchain fundamentals to building, testing and deploying secure decentralized applications.",
  durationWeeks: 12,
  status: "published" as const,
  topics: [
    "Blockchain fundamentals",
    "Cryptography and wallets",
    "Ethereum and EVM",
    "Solidity smart contracts",
    "Decentralized applications",
    "Smart contract security",
    "Testing and deployment",
    "Final capstone project",
  ],
  technologies: ["Solidity", "Ethereum", "Hardhat", "Foundry", "Ethers.js", "Next.js", "IPFS", "Git"],
  eligibility: "Open to learners who complete the SMIT admission process for Blockchain 8.0.",
};

/** Returns the canonical Blockchain 8.0 record, creating it only if it does not exist. */
export async function ensureCanonicalBootcamp() {
  await connectDB();
  const doc = await Bootcamp.findOneAndUpdate(
    { slug: BOOTCAMP_SLUG },
    { $setOnInsert: BOOTCAMP_DEFAULTS },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
  );
  return doc;
}

/** Reads the canonical record without inserting anything. */
export async function getCanonicalBootcamp() {
  await connectDB();
  return Bootcamp.findOne({ slug: BOOTCAMP_SLUG });
}
