/**
 * What an Indian car number says about itself: the state and, for the codes below, the RTO city.
 * It works entirely in the browser: the number is never sent anywhere or saved.
 *
 * Codes we aren't sure of are left out on purpose. The state is still shown and the seller
 * types the city, which is better than filling in a wrong one.
 */
export interface PlateInfo {
  /** "PB-65", or "BH" for the all-India Bharat series. */
  code: string;
  state: string;
  city: string | null;
}

const STATES: Record<string, string> = {
  AN: "Andaman and Nicobar", AP: "Andhra Pradesh", AR: "Arunachal Pradesh", AS: "Assam", BR: "Bihar", CG: "Chhattisgarh",
  CH: "Chandigarh", DD: "Dadra and Nagar Haveli and Daman and Diu", DL: "Delhi", DN: "Dadra and Nagar Haveli", GA: "Goa",
  GJ: "Gujarat", HP: "Himachal Pradesh", HR: "Haryana", JH: "Jharkhand", JK: "Jammu and Kashmir", KA: "Karnataka",
  KL: "Kerala", LA: "Ladakh", LD: "Lakshadweep", MH: "Maharashtra", ML: "Meghalaya", MN: "Manipur", MP: "Madhya Pradesh",
  MZ: "Mizoram", NL: "Nagaland", OD: "Odisha", OR: "Odisha", PB: "Punjab", PY: "Puducherry", RJ: "Rajasthan", SK: "Sikkim",
  TG: "Telangana", TN: "Tamil Nadu", TR: "Tripura", TS: "Telangana", UA: "Uttarakhand", UK: "Uttarakhand",
  UP: "Uttar Pradesh", WB: "West Bengal",
};

/** Every code of these is one city. */
const CITY_STATES: Record<string, string> = { CH: "Chandigarh", DL: "Delhi" };

// PB-01 and HR-70 are state-wide offices, so they name no city.
const CITIES: Record<string, Record<number, string>> = {
  PB: {
    2: "Amritsar", 3: "Bathinda", 4: "Faridkot", 5: "Ferozepur", 6: "Gurdaspur", 7: "Hoshiarpur", 8: "Jalandhar", 9: "Kapurthala",
    10: "Ludhiana", 11: "Patiala", 12: "Rupnagar", 13: "Sangrur", 14: "Ajnala", 15: "Abohar", 16: "Anandpur Sahib",
    17: "Baba Bakala", 18: "Batala", 19: "Barnala", 20: "Balachaur", 21: "Dasuya", 22: "Fazilka", 23: "Fatehgarh Sahib",
    24: "Garhshankar", 25: "Jagraon", 26: "Khanna", 27: "Kharar", 28: "Malerkotla", 29: "Moga", 30: "Muktsar", 31: "Mansa",
    32: "Nawanshahr", 33: "Nakodar", 34: "Nabha", 35: "Pathankot", 36: "Phagwara", 37: "Phillaur", 38: "Patti", 39: "Rajpura",
    40: "Rampura Phul", 41: "Sultanpur Lodhi", 42: "Samana", 43: "Samrala", 44: "Sunam", 45: "Talwandi Sabo", 46: "Tarn Taran",
    47: "Zira", 48: "Amloh", 49: "Khamano", 50: "Budhlada", 51: "Sardulgarh", 52: "Bassi Pathana", 53: "Malout", 54: "Mukerian",
    55: "Payal", 56: "Raikot", 57: "Bholath", 58: "Dera Baba Nanak", 59: "Dhuri", 60: "Gidderbaha", 61: "Jalalabad", 62: "Jaitu",
    63: "Khadoor Sahib", 64: "Moonak", 65: "Mohali", 66: "Nihal Singh Wala", 67: "Shahkot", 68: "Dhar Kalan", 69: "Bagha Purana",
    70: "Dera Bassi", 71: "Chamkaur Sahib", 72: "Patran", 73: "Tapa", 74: "Nangal", 75: "Lehra", 76: "Dharamkot",
    77: "Guru Har Sahai",
  },
  HR: {
    1: "Ambala", 2: "Yamunanagar", 3: "Panchkula", 4: "Naraingarh", 5: "Karnal", 6: "Panipat", 7: "Kurukshetra", 8: "Kaithal",
    9: "Guhla", 10: "Sonipat", 11: "Gohana", 12: "Rohtak", 13: "Bahadurgarh", 14: "Jhajjar", 15: "Meham", 16: "Bhiwani",
    17: "Siwani", 18: "Loharu", 19: "Charkhi Dadri", 20: "Hisar", 21: "Hansi", 22: "Fatehabad", 23: "Tohana", 24: "Sirsa",
    25: "Dabwali", 26: "Gurgaon", 27: "Nuh", 28: "Ferozepur Jhirka", 29: "Ballabgarh", 30: "Palwal", 31: "Jind", 32: "Narwana",
    33: "Safidon", 34: "Mahendragarh", 35: "Narnaul", 36: "Rewari", 37: "Ambala", 38: "Faridabad", 39: "Hisar", 40: "Assandh",
    41: "Pehowa", 42: "Ganaur", 43: "Kosli", 44: "Ellenabad", 45: "Karnal", 46: "Rohtak", 47: "Rewari", 48: "Tosham", 49: "Kalka",
    50: "Hodal", 51: "Faridabad", 52: "Hathin", 54: "Barara", 55: "Gurgaon", 56: "Jind", 57: "Sirsa", 58: "Yamunanagar",
    59: "Ratia", 60: "Samalkha", 61: "Bhiwani", 62: "Fatehabad", 63: "Jhajjar", 64: "Kaithal", 65: "Kurukshetra", 67: "Panipat",
    68: "Panchkula", 69: "Sonipat", 71: "Bilaspur (Haryana)", 72: "Gurgaon", 78: "Shahabad", 79: "Kharkhoda", 80: "Barwala",
  },
  HP: {
    3: "Shimla", 6: "Rampur", 8: "Chopal", 9: "Theog", 10: "Rohru", 11: "Arki", 12: "Nalagarh", 13: "Kandaghat", 14: "Solan",
    15: "Parwanoo", 16: "Rajgarh", 17: "Paonta Sahib", 18: "Nahan", 19: "Amb", 20: "Una", 22: "Hamirpur", 23: "Ghumarwin",
    24: "Bilaspur", 28: "Sarkaghat", 29: "Jogindernagar", 30: "Karsog", 31: "Sundernagar", 33: "Mandi", 34: "Kullu", 36: "Dehra",
    37: "Palampur", 38: "Nurpur", 39: "Dharamshala", 40: "Kangra", 47: "Dalhousie", 48: "Chamba", 53: "Baijnath", 58: "Manali",
    63: "Shimla", 64: "Solan", 65: "Mandi", 66: "Kullu", 67: "Hamirpur", 68: "Dharamshala", 69: "Bilaspur", 71: "Nahan",
    72: "Una", 73: "Chamba",
  },
  // Big cities elsewhere; add more codes here as sellers from other states join.
  GJ: { 1: "Ahmedabad", 5: "Surat", 6: "Vadodara", 27: "Ahmedabad" },
  JK: { 1: "Srinagar", 2: "Jammu" },
  KA: { 1: "Bengaluru", 2: "Bengaluru", 3: "Bengaluru", 4: "Bengaluru", 5: "Bengaluru" },
  MH: { 1: "Mumbai", 2: "Mumbai", 3: "Mumbai", 4: "Thane", 12: "Pune", 14: "Pimpri-Chinchwad", 31: "Nagpur", 43: "Navi Mumbai", 47: "Mumbai" },
  MP: { 4: "Bhopal", 9: "Indore" },
  RJ: { 14: "Jaipur" },
  UK: { 7: "Dehradun" },
  UP: { 14: "Ghaziabad", 16: "Noida", 32: "Lucknow", 78: "Kanpur", 80: "Agra" },
};

/** "pb 65-ab 1234" -> "PB65AB1234" */
export function cleanPlate(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Reads the RTO as soon as enough of the number is typed; null while it isn't recognisable. */
export function readPlate(raw: string): PlateInfo | null {
  const plate = cleanPlate(raw);
  if (/^\d{2}BH\d{0,4}[A-Z]{0,2}$/.test(plate)) return { code: "BH", state: "All India (BH series)", city: null };
  // The office is two digits, or one in older numbers and Delhi's (DL 3C AB 1234), where a letter follows.
  const m = plate.match(/^([A-Z]{2})(?:(\d{2})(?=$|[A-Z]|\d{1,4}$)|(\d)(?=[A-Z]))[A-Z]{0,3}\d{0,4}$/);
  if (!m || !STATES[m[1]]) return null;
  const office = Number(m[2] ?? m[3]);
  if (office === 0) return null;
  return {
    code: `${m[1]}-${String(office).padStart(2, "0")}`,
    state: STATES[m[1]],
    city: CITY_STATES[m[1]] ?? CITIES[m[1]]?.[office] ?? null,
  };
}
