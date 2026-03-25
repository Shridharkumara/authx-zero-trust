import React, { createContext, useContext, useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { useToast } from '@/hooks/use-toast';

export type RiskLevel = 'Low' | 'Medium' | 'High';
export type Decision = 'Allow' | 'OTP' | 'Block';

export interface AuthEvent {
  id: string;
  user: string;
  action: string;
  reason: string;
  risk: RiskLevel;
  score: number;
  time: string;
  loc: string;
  timestamp: number;
}

export interface Policies {
  otpThreshold: number;
  blockThreshold: number;
}

interface LoginParams {
  email: string;
  isNewDevice: boolean;
  isNewLocation: boolean;
  isOddTime: boolean;
  failedAttempts: number;
  mockLocation: string;
}

interface SecurityContextType {
  events: AuthEvent[];
  policies: Policies;
  setPolicies: (p: Policies) => void;
  currentUser: any;
  registeredUsers: string[];
  checkUserExists: (email: string) => boolean;
  login: (params: LoginParams) => { score: number; decision: Decision; risk: RiskLevel; reasons: string[] };
  logout: (reason?: string) => void;
  addEvent: (e: Omit<AuthEvent, 'id' | 'timestamp' | 'time'>) => void;
  logFailedAttempt: (email: string, reason: string) => void;
}

const SecurityContext = createContext<SecurityContextType | null>(null);

const initialEvents: AuthEvent[] = [
  { id: '1', user: "j.smith@corp.com", action: "Step-up MFA Required", reason: "New Location", risk: "Medium", score: 45, time: "2 mins ago", timestamp: Date.now() - 120000, loc: "Berlin, DE" },
  { id: '2', user: "a.davis@corp.com", action: "Access Blocked", reason: "Impossible Travel", risk: "High", score: 85, time: "15 mins ago", timestamp: Date.now() - 900000, loc: "Moscow, RU" },
  { id: '3', user: "m.lee@corp.com", action: "Invisible Auth", reason: "Trusted Context", risk: "Low", score: 12, time: "1 hr ago", timestamp: Date.now() - 3600000, loc: "New York, US" },
];

// Mock database of valid users
const validUsers = [
  "admin@authx.com",
  "user@authx.com",
  "j.smith@corp.com",
  "a.davis@corp.com",
  "m.lee@corp.com"
];

export function SecurityProvider({ children }: { children: React.ReactNode }) {
  const [events, setEvents] = useState<AuthEvent[]>(initialEvents);
  const [policies, setPolicies] = useState<Policies>({ otpThreshold: 30, blockThreshold: 70 });
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const addEvent = (e: Omit<AuthEvent, 'id' | 'timestamp' | 'time'>) => {
    const newEvent: AuthEvent = {
      ...e,
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      time: 'Just now'
    };
    setEvents(prev => [newEvent, ...prev]);
  };

  const checkUserExists = (email: string) => {
    return validUsers.includes(email.toLowerCase().trim());
  };

  const logFailedAttempt = (email: string, reason: string) => {
    addEvent({
      user: email || 'unknown',
      action: 'Access Blocked',
      reason: reason,
      risk: 'High',
      score: 100, // Automatic high score for invalid users/attempts
      loc: 'System'
    });
  };

  const login = (params: LoginParams) => {
    let score = 5; // Base score
    const reasons: string[] = [];

    if (params.isNewDevice) {
      score += 25;
      reasons.push("New Device");
    }
    if (params.isNewLocation) {
      score += 30;
      reasons.push("Location Anomaly");
    }
    if (params.isOddTime) {
      score += 15;
      reasons.push("Unusual Time");
    }
    if (params.failedAttempts > 0) {
      score += params.failedAttempts * 10;
      reasons.push(`${params.failedAttempts} Failed Attempts`);
    }

    let decision: Decision = 'Allow';
    let risk: RiskLevel = 'Low';

    if (score >= policies.blockThreshold) {
      decision = 'Block';
      risk = 'High';
    } else if (score >= policies.otpThreshold) {
      decision = 'OTP';
      risk = 'Medium';
    } else {
      decision = 'Allow';
      risk = 'Low';
    }

    const action = decision === 'Block' ? 'Access Blocked' : decision === 'OTP' ? 'Step-up MFA Required' : 'Invisible Auth';
    const reason = reasons.length > 0 ? reasons.join(', ') : 'Trusted Context';

    addEvent({
      user: params.email || 'unknown@user.com',
      action,
      reason,
      risk,
      score,
      loc: params.mockLocation || 'Unknown'
    });

    if (decision === 'Allow' || decision === 'OTP') {
      // Only set user if they passed initial risk checks (OTP means they are pending verification, 
      // but we store them temporarily or wait for OTP success. For simplicity, we set it but handle routing in Login component)
      setCurrentUser({ email: params.email, score, risk });
    }

    return { score, decision, risk, reasons };
  };

  const logout = (reason?: string) => {
    if (currentUser) {
      addEvent({
        user: currentUser.email,
        action: 'Session Terminated',
        reason: reason || 'User Logout',
        risk: reason ? 'High' : 'Low',
        score: currentUser.score,
        loc: 'System'
      });
    }
    setCurrentUser(null);
    setLocation('/login');
    if (reason) {
      toast({
        title: "Session Terminated",
        description: reason,
        variant: "destructive",
      });
    }
  };

  // Continuous Auth Simulation
  useEffect(() => {
    if (!currentUser) return;

    const interval = setInterval(() => {
      // 5% chance every 10 seconds to simulate a behavioral anomaly
      if (Math.random() < 0.05) {
        logout("Continuous Auth: Behavioral anomaly detected (Typing speed erratic)");
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [currentUser]);

  // Update relative times periodically
  useEffect(() => {
    const interval = setInterval(() => {
      setEvents(prev => prev.map(e => {
        const diffMs = Date.now() - e.timestamp;
        const diffMins = Math.floor(diffMs / 60000);
        let timeStr = 'Just now';
        if (diffMins > 60) {
          timeStr = `${Math.floor(diffMins / 60)} hrs ago`;
        } else if (diffMins > 0) {
          timeStr = `${diffMins} mins ago`;
        }
        return { ...e, time: tiSmeStr };
      }));
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  return (
    <SecurityContext.Provider value={{ 
      events, 
      policies, 
      setPolicies, 
      currentUser, 
      registeredUsers: validUsers,
      checkUserExists,
      login, 
      logout, 
      addEvent,
      logFailedAttempt
    }}>
      {children}
    </SecurityContext.Provider>
  );
}

export function useSecurity() {
  const context = useContext(SecurityContext);
  if (!context) throw new Error("useSecurity must be used within SecurityProvider");
  return context;
}