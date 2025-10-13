import { Injectable } from '@angular/core';
import { FirebaseService, CrimeReport } from './firebase.service';
import { Observable, map } from 'rxjs';
import { kmeans } from 'ml-kmeans';

export interface CrimeHotspot {
  id: string;
  centroid: [number, number];
  reports: CrimeReport[];
  riskLevel: 'High' | 'Medium' | 'Low';
  severityScore: number;
  crimeTypes: { [key: string]: number };
  suggestions: string[];
}

export interface CrimePattern {
  crimeType: string;
  count: number;
  percentage: number;
  trend: 'up' | 'down' | 'stable';
  severity: number;
}

@Injectable({
  providedIn: 'root'
})
export class AnalyticsService {
  private crimeSeverityWeights: { [key: string]: number } = {
    'assault': 3,
    'robbery': 3,
    'burglary': 2,
    'drug': 2,
    'harassment': 2,
    'theft': 1,
    'vandalism': 1,
    'fraud': 1,
    'suspicious': 0.5,
    'other': 1
  };

  constructor(private firebaseService: FirebaseService) {}

  getCrimeHotspots(): Observable<CrimeHotspot[]> {
    return this.firebaseService.getReports().pipe(
      map(reports => {
        const verifiedReports = reports.filter(r => r.status === 'verified' && r.lat && r.lng);
        if (verifiedReports.length < 4) {
          return [];
        }

        // Prepare data for K-means
        const data = verifiedReports.map(r => [r.lat!, r.lng!]);

        // Adaptive clusters: min 4, max 5 based on data size
        const k = Math.min(5, Math.max(4, Math.floor(verifiedReports.length / 10)));

        const result = kmeans(data, k, {});

        const hotspots: CrimeHotspot[] = [];

        for (let i = 0; i < k; i++) {
          const clusterReports = verifiedReports.filter((_, index) => result.clusters[index] === i);

          if (clusterReports.length > 0) {
            const centroid: [number, number] = [
              result.centroids[i][0],
              result.centroids[i][1]
            ];

            const severityScore = clusterReports.reduce((sum, r) =>
              sum + (this.crimeSeverityWeights[r.crimeType] || 1), 0
            );

            const riskLevel = this.calculateRiskLevel(clusterReports.length, severityScore);

            const crimeTypes = clusterReports.reduce((acc: { [key: string]: number }, report) => {
              acc[report.crimeType] = (acc[report.crimeType] || 0) + 1;
              return acc;
            }, {});

            const suggestions = this.generateSuggestions(riskLevel, clusterReports.length, severityScore);

            hotspots.push({
              id: `hotspot-${i}`,
              centroid,
              reports: clusterReports,
              riskLevel,
              severityScore,
              crimeTypes,
              suggestions
            });
          }
        }

        return hotspots;
      })
    );
  }

  getCrimePatterns(): Observable<CrimePattern[]> {
    return this.firebaseService.getReports().pipe(
      map(reports => {
        const verifiedReports = reports.filter(r => r.status === 'verified');

        const totalReports = verifiedReports.length;
        if (totalReports === 0) return [];

        const crimeCounts: { [key: string]: number } = {};
        verifiedReports.forEach(r => {
          crimeCounts[r.crimeType] = (crimeCounts[r.crimeType] || 0) + 1;
        });

        const patterns: CrimePattern[] = Object.entries(crimeCounts)
          .map(([crimeType, count]) => ({
            crimeType,
            count,
            percentage: (count / totalReports) * 100,
            trend: 'stable' as 'up' | 'down' | 'stable', // Simplified, could be enhanced with time series
            severity: this.crimeSeverityWeights[crimeType] || 1
          }))
          .sort((a, b) => b.count - a.count);

        return patterns;
      })
    );
  }

  private calculateRiskLevel(count: number, severity: number): 'High' | 'Medium' | 'Low' {
    if (count > 15 || severity > 7) return 'High';
    if (count > 7 || severity > 4) return 'Medium';
    return 'Low';
  }

  private generateSuggestions(riskLevel: string, count: number, severity: number): string[] {
    const suggestions: string[] = [];

    if (riskLevel === 'High') {
      suggestions.push('Deploy additional patrol units');
      suggestions.push('Install surveillance cameras');
      suggestions.push('Community awareness campaigns');
    } else if (riskLevel === 'Medium') {
      suggestions.push('Increase patrol frequency');
      suggestions.push('Neighborhood watch programs');
    } else {
      suggestions.push('Regular monitoring');
      suggestions.push('Community engagement');
    }

    if (severity > 5) {
      suggestions.push('Priority response training');
    }

    return suggestions;
  }
}
