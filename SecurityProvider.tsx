import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { useLocation } from 'wouter';
import { useToast } from '@/hooks/use-toast';
import { ShieldAlert, AlertTriangle } from 'lucide-react';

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
  const { toast, dismiss } = useToast();
  
  // Track notification timeout IDs to clear them if needed
  const notificationTimeouts = useRef<NodeJS.Timeout[]>([]);

  const triggerPushNotification = (event: AuthEvent) => {
    // Determine notification style based on risk
    const variant = event.risk === 'High' ? 'destructive' : 'default';
    const Icon = event.risk === 'High' ? ShieldAlert : AlertTriangle;
    
    // We only want to show toast for High/Medium risk events
    if (event.risk !== 'Low') {
      const { id: toastId } = toast({
        title: `Security Alert: ${event.action}`,
        description: (
          <div className="mt-2 flex flex-col gap-1">
            <span className="font-mono text-xs">User: {event.user}</span>
            <span className="font-mono text-xs">Reason: {event.reason}</span>
            <span className="font-mono text-xs">Location: {event.loc}</span>
          </div>
        ),
        variant,
        duration: 10000, // Show longer for critical alerts
      });
      
      // Auto-dismiss after 10 seconds just in case
      const timeoutId = setTimeout(() => {
        dismiss(toastId);
      }, 10000);
      
      notificationTimeouts.current.push(timeoutId);
    }
  };

  const addEvent = (e: Omit<AuthEvent, 'id' | 'timestamp' | 'time'>) => {
    const newEvent: AuthEvent = {
      ...e,
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      time: 'Just now'
    };
    setEvents(prev => [newEvent, ...prev]);
    
    // Trigger push notification for new high/medium risk events
    triggerPushNotification(newEvent);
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

  // Simulate incoming random global threats for the dashboard live view
  useEffect(() => {
    // Only run this if we are currently looking at the dashboard
    // so we don't bombard the user with toasts during login
    const isDashboard = window.location.pathname.startsWith('/dashboard');
    
    if (isDashboard) {
      const threatInterval = setInterval(() => {
        // 10% chance every 15 seconds to simulate a random global event
        if (Math.random() < 0.1) {
           const randomUsers = ["hacker@unknown.net", "botnet-node-4", "compromised@corp.com"];
           const randomLocs = ["Pyongyang, RU", "Unknown IP", "Tor Exit Node"];
           
           addEvent({
             user: randomUsers[Math.floor(Math.random() * randomUsers.length)],
             action: 'Access Blocked',
             reason: 'Known Malicious IP',
             risk: 'High',
             score: 95,
             loc: randomLocs[Math.floor(Math.random() * randomLocs.length)]
           });
        }
      }, 15000);
      
      return () => clearInterval(threatInterval);
    }
  }, []);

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
        return { ...e, time: timeStr };
      }));
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      notificationTimeouts.current.forEach(clearTimeout);
    };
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