// [sport, category, fee in rupees, registrations]. No production participant data.
const categories = [
  ["Cricket", "Open Men", 1000, 166],
  ["Cricket", "Open Women", 1000, 82],
  ["Football", "Open Men", 1000, 146],
  ["Basketball", "Open Men", 1000, 68],
  ["Basketball", "Open Women", 1000, 48],
  ["Lawn Tennis", "Under-14 Boys", 0, 26],
  ["Lawn Tennis", "Under-14 Girls", 0, 21],
  ["Lawn Tennis", "Under-17 Boys", 0, 29],
  ["Lawn Tennis", "Under-17 Girls", 0, 26],
  ["Lawn Tennis", "Open Men", 500, 54],
  ["Lawn Tennis", "Open Mixed Doubles", 1000, 22],
  ["Kho-Kho", "Under-14 Boys", 0, 26],
  ["Kho-Kho", "Under-14 Girls", 0, 19],
  ["Kho-Kho", "Under-17 Boys", 0, 25],
  ["Kho-Kho", "Under-17 Girls", 0, 18],
  ["Chess", "Under-14 Boys", 0, 51],
  ["Chess", "Under-14 Girls", 0, 38],
  ["Chess", "Under-17 Boys", 0, 47],
  ["Chess", "Under-17 Girls", 0, 36],
  ["Chess", "Open Combined", 500, 111],
  ["Archery", "Under-14 Boys", 0, 19],
  ["Archery", "Under-14 Girls", 0, 13],
  ["Archery", "Under-17 Boys", 0, 18],
  ["Archery", "Under-17 Girls", 0, 12],
  ["Table Tennis", "Under-14 Boys", 0, 23],
  ["Table Tennis", "Under-14 Girls", 0, 16],
  ["Table Tennis", "Under-17 Boys", 0, 28],
  ["Table Tennis", "Under-17 Girls", 0, 21],
  ["Table Tennis", "Open Men", 500, 55],
  ["Table Tennis", "Open Mixed Doubles", 1000, 20],
];

const women = ["Neha", "Aditi", "Riya", "Kavya", "Meera", "Sana", "Isha", "Tanvi", "Anaya", "Nisha", "Priya", "Divya", "Diya", "Anjali"];
const men = ["Kabir", "Aarav", "Nikhil", "Arjun", "Sahil", "Aditya", "Ishaan", "Rohan", "Om", "Vihaan", "Rahul", "Vikram", "Tejas", "Arnav"];
const last = ["Joshi", "Rao", "Patil", "Khan", "Shinde", "More", "Deshmukh", "Jadhav", "Pawar", "Shaikh", "Kulkarni", "Chavan", "Jain"];
const clubs = ["Jalna", "City", "Deccan", "Royal", "United", "Marathwada", "Golden", "Rising", "Krida", "Shivaji"];
const teams = ["Lions", "Falcons", "Strikers", "Stars", "Warriors", "Tigers", "Rangers", "Knights", "Titans", "Eagles"];

export function mockRegistrations() {
  const rows = [];
  let seed = 173;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (const [sport, category, fee, count] of categories) {
    const team = ["Cricket", "Football", "Basketball", "Kho-Kho"].includes(sport);
    for (let i = 0; i < count; i++) {
      const first = /Women|Girls/.test(category) || (/Combined|Mixed/.test(category) && i % 2) ? women : men;
      const name = first[i % first.length] + " " + last[(Math.floor(i / first.length) + i) % last.length];
      const club = clubs[i % clubs.length] + " " + teams[Math.floor(i / 10) % teams.length] + (i >= 100 ? " B" : "");
      rows.push({
        name, team: team ? club : "", sport, category, fee,
        status: fee === 0 ? "Free" : random() < 0.15 ? "Pending" : "Paid",
      });
    }
  }
  // Mix sports in a repeatable order and keep each reference stable across refreshes.
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  return rows.map((row, i) => ({ ...row, id: "JSF-" + (10001 + i) }));
}
