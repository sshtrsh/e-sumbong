import { Component, AfterViewInit, OnDestroy } from '@angular/core';
import * as L from 'leaflet';
import 'leaflet.heat';
import { FirebaseService, CrimeReport } from '../../services/firebase.service';
import { Observable, Subscription } from 'rxjs';

@Component({
  selector: 'app-map',
  templateUrl: './map.page.html',
  styleUrls: ['./map.page.scss'],
  standalone: false,
})
export class MapPage implements AfterViewInit, OnDestroy {
  private map!: L.Map;
  private markers: L.Marker[] = [];
  private heatmapLayer: any;
  private reportsSubscription!: Subscription;

  // Map settings
  viewType: 'markers' | 'heatmap' | 'clusters' = 'markers';
  selectedCrimeTypes: string[] = [];
  showStatsPanel: boolean = false;

  private currentReports: CrimeReport[] = [];

  // Firebase data
  reports$: Observable<CrimeReport[]>;

  // Crime types for filtering
  crimeTypes = [
    { value: 'theft', label: 'Theft', color: '#ef4444' },
    { value: 'robbery', label: 'Robbery', color: '#dc2626' },
    { value: 'assault', label: 'Assault', color: '#f59e0b' },
    { value: 'burglary', label: 'Burglary', color: '#d97706' },
    { value: 'vandalism', label: 'Vandalism', color: '#7c3aed' },
    { value: 'drug', label: 'Drug', color: '#ec4899' },
    { value: 'fraud', label: 'Fraud', color: '#8b5cf6' },
    { value: 'harassment', label: 'Harassment', color: '#06b6d4' },
    { value: 'suspicious', label: 'Suspicious', color: '#10b981' },
    { value: 'other', label: 'Other', color: '#6b7280' }
  ];

  constructor(private firebaseService: FirebaseService) {
    this.reports$ = this.firebaseService.getReports();
  }

  ngAfterViewInit() {
    setTimeout(() => {
      this.initializeMap();
      this.loadMapData();
    }, 100);
  }

  ngOnDestroy() {
    if (this.reportsSubscription) {
      this.reportsSubscription.unsubscribe();
    }
    if (this.map) {
      this.map.remove();
    }
  }

  private initializeMap() {
    try {
      // Default center (can be updated based on barangay location)
      const defaultCenter: L.LatLngExpression = [14.2000, 121.1530];

      this.map = L.map('map').setView(defaultCenter, 15);

      // Add OpenStreetMap tiles
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18
      }).addTo(this.map);

      // Add scale control
      L.control.scale({ imperial: false }).addTo(this.map);

      // Subscribe to reports and update map when data changes
      this.reportsSubscription = this.reports$.subscribe(reports => {
        this.currentReports = reports;
        this.updateMapView(reports);
      });

    } catch (error) {
      console.error('Error initializing map:', error);
    }
  }

  private loadMapData() {
    // Data is loaded via subscription in initializeMap
  }

  // View type controls
  setViewType(type: 'markers' | 'heatmap' | 'clusters') {
    this.viewType = type;
    this.updateMapView(this.currentReports);
  }

  // Crime type filtering
  toggleCrimeType(crimeType: string) {
    const index = this.selectedCrimeTypes.indexOf(crimeType);
    if (index > -1) {
      this.selectedCrimeTypes.splice(index, 1);
    } else {
      this.selectedCrimeTypes.push(crimeType);
    }
    this.updateMapView(this.currentReports);
  }



  // Stats panel toggle
  toggleStatsPanel() {
    this.showStatsPanel = !this.showStatsPanel;
  }

  private updateMapView(reports: CrimeReport[]) {
    this.clearMapLayers();

    const filteredReports = this.getFilteredReports(reports);

    if (this.viewType === 'markers') {
      this.showMarkers(filteredReports);
    } else if (this.viewType === 'heatmap') {
      this.showHeatmap(filteredReports);
    } else if (this.viewType === 'clusters') {
      this.showClusters(filteredReports);
    }

    // Fit map to show all markers if there are any
    if (filteredReports.length > 0 && this.markers.length > 0) {
      const group = new (L as any).featureGroup(this.markers);
      this.map.fitBounds(group.getBounds().pad(0.1));
    }
  }

  private showMarkers(reports: CrimeReport[]) {
    reports.forEach(report => {
      if (report.lat && report.lng) {
        const icon = this.getCrimeIcon(report.crimeType);
        const marker = L.marker([report.lat, report.lng], { icon })
          .bindPopup(this.createPopupContent(report))
          .addTo(this.map);

        this.markers.push(marker);
      }
    });
  }

  private showHeatmap(reports: CrimeReport[]) {
    // Create density-based heat points
    const heatPoints: [number, number, number][] = [];

    // Group reports by location to create density
    const locationGroups: { [key: string]: CrimeReport[] } = {};
    reports.forEach(report => {
      if (report.lat && report.lng) {
        const key = `${report.lat.toFixed(4)},${report.lng.toFixed(4)}`;
        if (!locationGroups[key]) {
          locationGroups[key] = [];
        }
        locationGroups[key].push(report);
      }
    });

    // Create heat points with intensity based on density
    Object.values(locationGroups).forEach(group => {
      const firstReport = group[0];
      const intensity = Math.min(group.length * 0.5, 3); // Scale intensity, max 3
      heatPoints.push([firstReport.lat!, firstReport.lng!, intensity]);
    });

    if (heatPoints.length > 0) {
      // @ts-ignore - Leaflet heat plugin
      this.heatmapLayer = L.heatLayer(heatPoints, {
        radius: 30,
        blur: 20,
        maxZoom: 16,
        max: 3,
        gradient: {
          0.2: 'blue',
          0.4: 'cyan',
          0.6: 'lime',
          0.8: 'yellow',
          1.0: 'red'
        }
      }).addTo(this.map);
    }
  }

  private showClusters(reports: CrimeReport[]) {
    // For now, show markers as clusters (can be enhanced with leaflet.markercluster later)
    this.showMarkers(reports);
  }

  private getCrimeIcon(crimeType: string): L.Icon {
    const crimeTypeObj = this.crimeTypes.find(ct => ct.value === crimeType);
    const color = crimeTypeObj ? crimeTypeObj.color : '#6b7280';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="40" viewBox="0 0 24 24">
      <path fill="${color}" stroke="#000" stroke-width="1.6" stroke-linejoin="round" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
      <circle cx="12" cy="9.2" r="2.2" fill="#fff" stroke="#000" stroke-width="1"/>
    </svg>`;
    const url = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);

    return L.icon({
      iconUrl: url,
      iconSize: [28, 40],
      iconAnchor: [14, 40],
      popupAnchor: [0, -40]
    });
  }

  private createPopupContent(report: CrimeReport): string {
    const crimeTypeObj = this.crimeTypes.find(ct => ct.value === report.crimeType);
    const crimeTypeLabel = crimeTypeObj ? crimeTypeObj.label : 'Other';

    return `
      <div style="min-width: 200px; padding: 8px;">
        <div style="background: ${crimeTypeObj?.color}; color: white; padding: 4px 8px; border-radius: 4px; font-size: 12px; font-weight: bold; margin-bottom: 8px;">
          ${crimeTypeLabel}
        </div>
        <h3 style="margin: 0 0 8px 0; font-size: 14px;">${report.location}</h3>
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #666;"><strong>Date:</strong> ${report.date} ${report.time || ''}</p>
        <p style="margin: 0 0 6px 0; font-size: 12px; color: #666;"><strong>Description:</strong> ${report.description}</p>
        ${!report.anonymous ? `<p style="margin: 0 0 6px 0; font-size: 12px; color: #666;"><strong>Reporter:</strong> ${report.reporterName}</p>` : ''}
        <div style="margin-top: 8px; padding: 4px; background: #f3f4f6; border-radius: 4px; font-size: 11px;">
          Status: <strong>${report.status}</strong>
        </div>
      </div>
    `;
  }


  private clearMapLayers() {
    // Clear markers
    this.markers.forEach(marker => this.map.removeLayer(marker));
    this.markers = [];

    // Clear heatmap
    if (this.heatmapLayer) {
      this.map.removeLayer(this.heatmapLayer);
      this.heatmapLayer = null;
    }
  }

  private getFilteredReports(reports: CrimeReport[]): CrimeReport[] {
    let filtered = reports.filter(report => report.status === 'verified');

    if (this.selectedCrimeTypes.length > 0) {
      filtered = filtered.filter(report =>
        this.selectedCrimeTypes.includes(report.crimeType)
      );
    }

    return filtered;
  }

  // Statistics Methods
  getTotalReports(reports: CrimeReport[]): number {
    return reports.length;
  }

  getVerifiedReports(reports: CrimeReport[]): number {
    return reports.filter(report => report.status === 'verified').length;
  }

  getTopCrimes(reports: CrimeReport[]): any[] {
    const crimeCounts: { [key: string]: number } = {};

    reports.forEach(report => {
      crimeCounts[report.crimeType] = (crimeCounts[report.crimeType] || 0) + 1;
    });

    return Object.entries(crimeCounts)
      .map(([type, count]) => ({
        type: this.crimeTypes.find(ct => ct.value === type)?.label || type,
        count: count
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }

  getRecentReports(reports: CrimeReport[], days: number): number {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);

    return reports.filter(report =>
      new Date(report.timestamp) >= cutoffDate
    ).length;
  }

  getFilteredReportsCount(reports: CrimeReport[]): number {
    return this.getFilteredReports(reports).length;
  }

  openFilters() {
    console.log('Filters opened');
  }
}
