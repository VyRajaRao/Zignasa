import { Medicine, Schedule, DoseLog, User, Prescription, ParsedMedicine } from '@/types';

// Simulated API delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Generate unique IDs
export const generateId = () => Math.random().toString(36).substr(2, 9);

// Generate invite code
export const generateInviteCode = () => {
  return Math.random().toString(36).substr(2, 8).toUpperCase();
};

// Mock user authentication
export const mockLogin = async (email: string, password: string): Promise<User> => {
  await delay(500);
  
  // Simulate authentication
  if (!email || !password) {
    throw new Error('Email and password are required');
  }
  
  const user: User = {
    id: generateId(),
    name: email.split('@')[0],
    email,
    role: 'PATIENT',
    elderlyMode: false,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    caregiverInviteCode: generateInviteCode(),
    voiceRemindersEnabled: true,
    notificationsEnabled: true
  };
  
  return user;
};

export const mockSignup = async (
  name: string, 
  email: string, 
  password: string, 
  role: 'PATIENT' | 'CAREGIVER'
): Promise<User> => {
  await delay(500);
  
  if (!name || !email || !password) {
    throw new Error('All fields are required');
  }
  
  const user: User = {
    id: generateId(),
    name,
    email,
    role,
    elderlyMode: false,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    caregiverInviteCode: role === 'PATIENT' ? generateInviteCode() : undefined,
    voiceRemindersEnabled: true,
    notificationsEnabled: true
  };
  
  return user;
};

// Mock prescription parsing (simulates OCR)
export const parsePrescription = async (file: File): Promise<ParsedMedicine[]> => {
  await delay(2000); // Simulate OCR processing time
  
  // Return mock parsed data
  const mockParsedMedicines: ParsedMedicine[] = [
    {
      name: 'Metformin',
      strength: '500mg',
      frequency: 'Twice daily with meals',
      instructions: 'Take with food to reduce stomach upset',
      confirmed: false
    },
    {
      name: 'Lisinopril',
      strength: '10mg',
      frequency: 'Once daily in the morning',
      instructions: 'Monitor blood pressure regularly',
      confirmed: false
    },
    {
      name: 'Atorvastatin',
      strength: '20mg',
      frequency: 'Once daily at bedtime',
      instructions: 'Avoid grapefruit juice',
      confirmed: false
    }
  ];
  
  return mockParsedMedicines;
};

// Calculate next dose time based on schedule
export const getNextDoseTime = (schedule: Schedule): Date | null => {
  const now = new Date();
  const today = now.toISOString().split('T')[0];
  
  // Check if schedule is active
  if (schedule.endDate && new Date(schedule.endDate) < now) {
    return null;
  }
  
  if (new Date(schedule.startDate) > now) {
    return new Date(schedule.startDate);
  }
  
  // Find next dose time today
  for (const time of schedule.timesOfDay.sort()) {
    const [hours, minutes] = time.split(':').map(Number);
    const doseTime = new Date(today);
    doseTime.setHours(hours, minutes, 0, 0);
    
    if (doseTime > now) {
      return doseTime;
    }
  }
  
  // Next dose is tomorrow
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const [hours, minutes] = schedule.timesOfDay[0].split(':').map(Number);
  tomorrow.setHours(hours, minutes, 0, 0);
  
  return tomorrow;
};

// Calculate estimated depletion date
export const getEstimatedDepletionDate = (medicine: Medicine, schedule: Schedule): Date | null => {
  if (medicine.stockCount <= 0) return null;
  
  const dosesPerDay = schedule.timesOfDay.length * schedule.dosageAmount;
  const daysLeft = Math.floor(medicine.stockCount / dosesPerDay);
  
  const depletionDate = new Date();
  depletionDate.setDate(depletionDate.getDate() + daysLeft);
  
  return depletionDate;
};

// Get today's scheduled doses
export const getTodaysDoses = (
  medicines: Medicine[],
  schedules: Schedule[],
  doseLogs: DoseLog[]
): { time: string; medicine: Medicine; schedule: Schedule; status: 'PENDING' | 'TAKEN' | 'MISSED' | 'SKIPPED' }[] => {
  const today = new Date().toISOString().split('T')[0];
  const now = new Date();
  const doses: { time: string; medicine: Medicine; schedule: Schedule; status: 'PENDING' | 'TAKEN' | 'MISSED' | 'SKIPPED' }[] = [];
  
  for (const schedule of schedules) {
    const medicine = medicines.find(m => m.id === schedule.medicineId);
    if (!medicine) continue;
    
    // Check if schedule is active today
    if (new Date(schedule.startDate) > now) continue;
    if (schedule.endDate && new Date(schedule.endDate) < now) continue;
    
    // Check day of week for WEEKDAYS or CUSTOM_DAYS
    const dayOfWeek = now.getDay();
    if (schedule.frequencyType === 'WEEKDAYS' && (dayOfWeek === 0 || dayOfWeek === 6)) continue;
    if (schedule.frequencyType === 'CUSTOM_DAYS' && schedule.daysOfWeek && !schedule.daysOfWeek.includes(dayOfWeek)) continue;
    
    for (const time of schedule.timesOfDay) {
      const scheduledDateTime = `${today}T${time}:00`;
      
      // Check if dose was already logged
      const existingLog = doseLogs.find(
        log => log.medicineId === medicine.id && 
               log.scheduledTime.startsWith(scheduledDateTime.substring(0, 16))
      );
      
      let status: 'PENDING' | 'TAKEN' | 'MISSED' | 'SKIPPED' = 'PENDING';
      if (existingLog) {
        status = existingLog.status;
      } else {
        // Check if dose time has passed
        const [hours, minutes] = time.split(':').map(Number);
        const doseTime = new Date(today);
        doseTime.setHours(hours, minutes, 0, 0);
        
        if (doseTime < now && (now.getTime() - doseTime.getTime()) > 30 * 60 * 1000) {
          status = 'MISSED';
        }
      }
      
      doses.push({ time, medicine, schedule, status });
    }
  }
  
  return doses.sort((a, b) => a.time.localeCompare(b.time));
};

// Adherence calculation
export const calculateAdherence = (doseLogs: DoseLog[], days: number = 7): number => {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  
  const recentLogs = doseLogs.filter(log => new Date(log.scheduledTime) >= startDate);
  
  if (recentLogs.length === 0) return 100;
  
  const takenCount = recentLogs.filter(log => log.status === 'TAKEN').length;
  return Math.round((takenCount / recentLogs.length) * 100);
};
