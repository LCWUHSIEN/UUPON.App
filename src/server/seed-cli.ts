import { mkdirSync } from "node:fs";
import { openDatabase } from "./db";
import { seedDemo } from "./seed";

const file = process.env.UUPON_DB ?? "data/uupon.db";
mkdirSync("data", { recursive: true });
seedDemo(openDatabase(file));
console.log(`已重建示範資料：${file}`);
