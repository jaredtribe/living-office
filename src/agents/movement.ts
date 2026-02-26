/**
 * Agent Movement System
 * Owner: Samantha
 * 
 * Handles:
 * - Pathfinding between locations
 * - Walking animations
 * - Personality-driven movement styles
 * - Idle behaviors (coffee runs, stretches, etc.)
 * - Emotional expressions
 */

export interface Agent {
  id: string;
  name: string;
  position: { x: number; y: number };
  target?: { x: number; y: number };
  personality: AgentPersonality;
  state: AgentState;
}

export interface AgentPersonality {
  movementStyle: 'efficient' | 'flowing' | 'energetic';
  speed: number;
  idleBehaviors: string[];
}

export type AgentState = 'idle' | 'walking' | 'working' | 'thinking' | 'stuck' | 'celebrating';

// Samantha: Implement pathfinding, animation, personality behaviors here
