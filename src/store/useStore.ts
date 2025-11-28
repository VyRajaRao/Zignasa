import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { 
  User, 
  Medicine, 
  Schedule, 
  DoseLog, 
  Notification, 
  CaregiverLink,
  Prescription,
  DoseStatus
} from '@/types';

interface AppState {
  // Auth
  user: User | null;
  isAuthenticated: boolean;
  
  // Data
  medicines: Medicine[];
  schedules: Schedule[];
  doseLogs: DoseLog[];
  notifications: Notification[];
  caregiverLinks: CaregiverLink[];
  prescriptions: Prescription[];
  
  // UI State
  elderlyMode: boolean;
  
  // Auth actions
  login: (user: User) => void;
  logout: () => void;
  updateUser: (updates: Partial<User>) => void;
  
  // Medicine actions
  addMedicine: (medicine: Medicine) => void;
  updateMedicine: (id: string, updates: Partial<Medicine>) => void;
  deleteMedicine: (id: string) => void;
  
  // Schedule actions
  addSchedule: (schedule: Schedule) => void;
  updateSchedule: (id: string, updates: Partial<Schedule>) => void;
  deleteSchedule: (id: string) => void;
  
  // Dose log actions
  addDoseLog: (log: DoseLog) => void;
  updateDoseLog: (id: string, updates: Partial<DoseLog>) => void;
  logDose: (medicineId: string, scheduledTime: string, status: DoseStatus, notes?: string) => void;
  
  // Notification actions
  addNotification: (notification: Notification) => void;
  markNotificationRead: (id: string) => void;
  clearNotifications: () => void;
  
  // Caregiver actions
  addCaregiverLink: (link: CaregiverLink) => void;
  removeCaregiverLink: (id: string) => void;
  
  // Prescription actions
  addPrescription: (prescription: Prescription) => void;
  updatePrescription: (id: string, updates: Partial<Prescription>) => void;
  
  // UI actions
  toggleElderlyMode: () => void;
  
  // Stock management
  decrementStock: (medicineId: string, amount: number) => void;
}

const generateId = () => Math.random().toString(36).substr(2, 9);

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Initial state
      user: null,
      isAuthenticated: false,
      medicines: [],
      schedules: [],
      doseLogs: [],
      notifications: [],
      caregiverLinks: [],
      prescriptions: [],
      elderlyMode: false,
      
      // Auth actions
      login: (user) => set({ user, isAuthenticated: true, elderlyMode: user.elderlyMode }),
      logout: () => set({ 
        user: null, 
        isAuthenticated: false,
        medicines: [],
        schedules: [],
        doseLogs: [],
        notifications: [],
        caregiverLinks: [],
        prescriptions: []
      }),
      updateUser: (updates) => set((state) => ({
        user: state.user ? { ...state.user, ...updates } : null
      })),
      
      // Medicine actions
      addMedicine: (medicine) => set((state) => ({
        medicines: [...state.medicines, medicine]
      })),
      updateMedicine: (id, updates) => set((state) => ({
        medicines: state.medicines.map((m) => 
          m.id === id ? { ...m, ...updates } : m
        )
      })),
      deleteMedicine: (id) => set((state) => ({
        medicines: state.medicines.filter((m) => m.id !== id),
        schedules: state.schedules.filter((s) => s.medicineId !== id)
      })),
      
      // Schedule actions
      addSchedule: (schedule) => set((state) => ({
        schedules: [...state.schedules, schedule]
      })),
      updateSchedule: (id, updates) => set((state) => ({
        schedules: state.schedules.map((s) =>
          s.id === id ? { ...s, ...updates } : s
        )
      })),
      deleteSchedule: (id) => set((state) => ({
        schedules: state.schedules.filter((s) => s.id !== id)
      })),
      
      // Dose log actions
      addDoseLog: (log) => set((state) => ({
        doseLogs: [...state.doseLogs, log]
      })),
      updateDoseLog: (id, updates) => set((state) => ({
        doseLogs: state.doseLogs.map((l) =>
          l.id === id ? { ...l, ...updates } : l
        )
      })),
      logDose: (medicineId, scheduledTime, status, notes) => {
        const log: DoseLog = {
          id: generateId(),
          odcUserId: get().user?.id || '',
          medicineId,
          scheduledTime,
          takenTime: status === 'TAKEN' ? new Date().toISOString() : undefined,
          status,
          notes
        };
        set((state) => ({
          doseLogs: [...state.doseLogs, log]
        }));
        
        // Decrement stock if taken
        if (status === 'TAKEN') {
          const schedule = get().schedules.find(s => s.medicineId === medicineId);
          if (schedule) {
            get().decrementStock(medicineId, schedule.dosageAmount);
          }
        }
      },
      
      // Notification actions
      addNotification: (notification) => set((state) => ({
        notifications: [notification, ...state.notifications]
      })),
      markNotificationRead: (id) => set((state) => ({
        notifications: state.notifications.map((n) =>
          n.id === id ? { ...n, read: true } : n
        )
      })),
      clearNotifications: () => set((state) => ({
        notifications: state.notifications.map((n) => ({ ...n, read: true }))
      })),
      
      // Caregiver actions
      addCaregiverLink: (link) => set((state) => ({
        caregiverLinks: [...state.caregiverLinks, link]
      })),
      removeCaregiverLink: (id) => set((state) => ({
        caregiverLinks: state.caregiverLinks.filter((l) => l.id !== id)
      })),
      
      // Prescription actions
      addPrescription: (prescription) => set((state) => ({
        prescriptions: [...state.prescriptions, prescription]
      })),
      updatePrescription: (id, updates) => set((state) => ({
        prescriptions: state.prescriptions.map((p) =>
          p.id === id ? { ...p, ...updates } : p
        )
      })),
      
      // UI actions
      toggleElderlyMode: () => set((state) => {
        const newMode = !state.elderlyMode;
        if (state.user) {
          return {
            elderlyMode: newMode,
            user: { ...state.user, elderlyMode: newMode }
          };
        }
        return { elderlyMode: newMode };
      }),
      
      // Stock management
      decrementStock: (medicineId, amount) => set((state) => {
        const medicine = state.medicines.find(m => m.id === medicineId);
        if (!medicine) return state;
        
        const newStock = Math.max(0, medicine.stockCount - amount);
        const updatedMedicines = state.medicines.map(m =>
          m.id === medicineId ? { ...m, stockCount: newStock } : m
        );
        
        // Check for refill warning
        if (newStock <= medicine.refillThreshold && newStock > 0) {
          const notification: Notification = {
            id: generateId(),
            userId: state.user?.id || '',
            type: 'REFILL_WARNING',
            message: `${medicine.name} is running low. Only ${newStock} ${medicine.form}s remaining.`,
            medicineId: medicine.id,
            createdAt: new Date().toISOString(),
            read: false
          };
          return {
            medicines: updatedMedicines,
            notifications: [notification, ...state.notifications]
          };
        }
        
        return { medicines: updatedMedicines };
      })
    }),
    {
      name: 'medicine-reminder-storage'
    }
  )
);
