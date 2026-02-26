/**
 * Real-time State Integration
 * Owner: Jean
 * 
 * Handles:
 * - WebSocket connection to agent state
 * - Activity data feed (real vs demo mode)
 * - State synchronization
 * - Data source abstraction
 */

export interface AgentActivityData {
  agentId: string;
  status: 'active' | 'idle' | 'offline';
  currentTask?: string;
  lastMessage?: {
    timestamp: number;
    to?: string;
  };
}

export interface ActivitySource {
  connect(): Promise<void>;
  disconnect(): void;
  subscribe(callback: (data: AgentActivityData) => void): void;
}

// Jean: Implement WebSocket layer, demo mode fallback here
