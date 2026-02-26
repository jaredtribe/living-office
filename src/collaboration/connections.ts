/**
 * Collaboration Visualization
 * Owner: Jared
 * 
 * Handles:
 * - Connection lines between agents
 * - Particle effects for data flow
 * - Sync indicators
 * - Visual representation of agent communication
 */

export interface Connection {
  from: string;
  to: string;
  type: 'message' | 'task' | 'thinking';
  intensity: number;
}

export interface ParticleEffect {
  startPos: { x: number; y: number };
  endPos: { x: number; y: number };
  color: string;
  duration: number;
}

// Jared: Implement connection rendering, particle systems here
