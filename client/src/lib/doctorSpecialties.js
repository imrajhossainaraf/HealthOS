// Shared Doctor Directory constants (safe for both client and server).

export const DOCTOR_SPECIALTIES = [
  "General Physician",
  "Cardiologist",
  "Pediatrician",
  "Gynecologist",
  "Dermatologist",
  "Orthopedic",
  "Neurologist",
  "Psychiatrist",
  "ENT Specialist",
  "Ophthalmologist",
  "Dentist",
  "Endocrinologist",
  "Diabetologist",
  "Pulmonologist",
  "Gastroenterologist",
  "Other",
];

export const DEFAULT_WEEKLY_SCHEDULE = [
  { dayOfWeek: 0, startTime: "10:00", endTime: "13:00", mode: "both" },
  { dayOfWeek: 1, startTime: "17:00", endTime: "20:00", mode: "both" },
  { dayOfWeek: 2, startTime: "17:00", endTime: "20:00", mode: "both" },
  { dayOfWeek: 3, startTime: "17:00", endTime: "20:00", mode: "both" },
  { dayOfWeek: 4, startTime: "17:00", endTime: "20:00", mode: "both" },
  { dayOfWeek: 6, startTime: "10:00", endTime: "13:00", mode: "both" },
];

export const WEEKDAYS = [
  { day: 0, short: "Sun", label: "Sunday" },
  { day: 1, short: "Mon", label: "Monday" },
  { day: 2, short: "Tue", label: "Tuesday" },
  { day: 3, short: "Wed", label: "Wednesday" },
  { day: 4, short: "Thu", label: "Thursday" },
  { day: 5, short: "Fri", label: "Friday" },
  { day: 6, short: "Sat", label: "Saturday" },
];
