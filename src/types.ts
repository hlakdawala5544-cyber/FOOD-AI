export type FoodClassification = 'HEALTHY' | 'JUNK_LIMIT' | 'UNCERTAIN';

export interface ScanResult {
  classification: FoodClassification;
  foodName: string;
  reason: string;
  speechText: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  isFoodDetected: boolean;
}

export interface SessionStats {
  healthy: number;
  junk: number;
  uncertain: number;
}

export interface ScanHistoryItem extends ScanResult {
  id: string;
  scannedAt: number;
  thumbnail?: string;
}

export type AppScreen = 'HOME' | 'SCANNING' | 'RESULT';
