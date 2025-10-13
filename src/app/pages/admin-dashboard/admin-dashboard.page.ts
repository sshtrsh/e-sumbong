import { Component, OnInit, AfterViewInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';
import { FirebaseService, CrimeReport } from '../../services/firebase.service';
import { AnalyticsService, CrimeHotspot, CrimePattern } from '../../services/analytics.service';
import { Observable, Subscription } from 'rxjs';
import * as L from 'leaflet';
import { Chart, ChartType, ChartConfiguration } from 'chart.js/auto';

@Component({
  selector: 'app-admin-dashboard',
  templateUrl: './admin-dashboard.page.html',
  styleUrls: ['./admin-dashboard.page.scss'],
  standalone: false,
})
export class AdminDashboardPage implements OnInit, AfterViewInit, OnDestroy {
  reports$: Observable<CrimeReport[]>;
  selectedReport: CrimeReport | null = null;
  isLoading = false;
  stats: any = null;

  // Analytics data
  hotspots$: Observable<CrimeHotspot[]>;
  patterns$: Observable<CrimePattern[]>;
  private map!: L.Map;
  private hotspotMarkers: L.Marker[] = [];
  private subscriptions: Subscription[] = [];

  // Helper method to get object keys
  getObjectKeys(obj: any): string[] {
    return obj ? Object.keys(obj) : [];
  }

  constructor(
    private firebaseService: FirebaseService,
    private analyticsService: AnalyticsService,
    private alertController: AlertController,
    private loadingController: LoadingController,
    private toastController: ToastController
  ) {
    this.reports$ = this.firebaseService.getReports();
    this.hotspots$ = this.analyticsService.getCrimeHotspots();
    this.patterns$ = this.analyticsService.getCrimePatterns();
  }

  async ngOnInit() {
    // Analytics data is loaded via observables
  }

  ngAfterViewInit() {
    setTimeout(() => {
      this.initializeHotspotMap();
      this.loadAnalyticsData();
    }, 100);
  }

  ngOnDestroy() {
    this.subscriptions.forEach(sub => sub.unsubscribe());
    if (this.map) {
      this.map.remove();
    }
  }

  async reviewReport(report: CrimeReport, action: 'verify' | 'reject' | 'investigate' | 'delete') {
    this.selectedReport = report;

    let header = '';
    let message = '';
    let inputs: any[] = [];
    let buttonText = '';
    let buttonColor = '';

    switch (action) {
      case 'verify':
        header = 'Verify Report';
        message = 'Are you sure you want to verify this report? It will be marked as verified and visible on the public map.';
        buttonText = 'Verify';
        buttonColor = 'success';
        break;
      case 'investigate':
        header = 'Mark Under Investigation';
        message = 'Are you sure you want to mark this report as under investigation?';
        buttonText = 'Mark as Investigating';
        buttonColor = 'warning';
        break;
      case 'reject':
        header = 'Reject Report';
        message = 'Are you sure you want to reject this report? Please provide a reason.';
        inputs = [
          {
            name: 'reason',
            type: 'textarea',
            placeholder: 'Reason for rejection (required)',
            attributes: {
              maxlength: 200
            }
          }
        ];
        buttonText = 'Reject';
        buttonColor = 'danger';
        break;
      case 'delete':
        header = 'Delete Report';
        message = 'Are you sure you want to permanently delete this report? This action cannot be undone.';
        buttonText = 'Delete';
        buttonColor = 'danger';
        break;
    }

    const alert = await this.alertController.create({
      header,
      message,
      inputs,
      buttons: [
        {
          text: 'Cancel',
          role: 'cancel'
        },
        {
          text: buttonText,
          role: 'destructive',
          cssClass: buttonColor,
          handler: async (data) => {
            if (action === 'reject' && !data?.reason?.trim()) {
              const errorToast = await this.toastController.create({
                message: 'Please provide a reason for rejection.',
                duration: 2000,
                color: 'danger',
                position: 'bottom'
              });
              await errorToast.present();
              return false; // Keep alert open
            }
            await this.processReportAction(report, action, data?.reason);
            return undefined; // Close alert
          }
        }
      ]
    });

    await alert.present();
  }

  private async processReportAction(report: CrimeReport, action: 'verify' | 'reject' | 'investigate' | 'delete', reason?: string) {
    let loadingMessage = '';
    let successMessage = '';
    let newStatus: 'verified' | 'rejected' | 'investigating' = 'verified';

    switch (action) {
      case 'verify':
        loadingMessage = 'Verifying report...';
        successMessage = 'Report verified successfully';
        newStatus = 'verified' as const;
        break;
      case 'investigate':
        loadingMessage = 'Marking as under investigation...';
        successMessage = 'Report marked as under investigation';
        newStatus = 'investigating' as const;
        break;
      case 'reject':
        loadingMessage = 'Rejecting report...';
        successMessage = 'Report rejected successfully';
        newStatus = 'rejected' as const;
        break;
      case 'delete':
        loadingMessage = 'Deleting report...';
        successMessage = 'Report deleted successfully';
        break;
    }

    const loading = await this.loadingController.create({
      message: loadingMessage
    });
    await loading.present();

    try {
      const adminId = 'admin'; // In a real app, get from auth service

      if (action === 'delete') {
        await this.firebaseService.deleteReport(report.id!);
      } else {
        await this.firebaseService.updateReportStatus(
          report.id!,
          newStatus,
          adminId,
          reason
        );
      }

      const toast = await this.toastController.create({
        message: successMessage,
        duration: 2000,
        color: 'success',
        position: 'bottom'
      });
      await toast.present();

      this.selectedReport = null;
    } catch (error) {
      console.error('Error processing report action:', error);
      const toast = await this.toastController.create({
        message: 'Failed to process report action. Please try again.',
        duration: 2000,
        color: 'danger',
        position: 'bottom'
      });
      await toast.present();
    } finally {
      await loading.dismiss();
    }
  }

  getStatusColor(status: string): string {
    switch (status) {
      case 'verified': return 'success';
      case 'rejected': return 'danger';
      case 'pending': return 'warning';
      case 'investigating': return 'tertiary';
      default: return 'medium';
    }
  }

  getStatusIcon(status: string): string {
    switch (status) {
      case 'verified': return 'checkmark-circle';
      case 'rejected': return 'close-circle';
      case 'pending': return 'time';
      case 'investigating': return 'search';
      default: return 'help-circle';
    }
  }

  getStatusDisplay(status: string): string {
    switch (status) {
      case 'pending': return '⏳ Pending';
      case 'investigating': return '🔍 Investigating';
      case 'verified': return '✅ Verified';
      case 'rejected': return '❌ Rejected';
      default: return status;
    }
  }

  formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  getCrimeTypeLabel(type: string): string {
    const labels: { [key: string]: string } = {
      'theft': 'Theft / Larceny',
      'robbery': 'Robbery',
      'assault': 'Assault / Battery',
      'burglary': 'Burglary',
      'vandalism': 'Vandalism',
      'drug': 'Drug-related',
      'fraud': 'Fraud / Scam',
      'harassment': 'Harassment',
      'suspicious': 'Suspicious Activity',
      'other': 'Other'
    };
    return labels[type] || type;
  }

  // Analytics methods
  private initializeHotspotMap() {
    try {
      const defaultCenter: L.LatLngExpression = [14.2000, 121.1530];

      this.map = L.map('hotspot-map').setView(defaultCenter, 13);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 18
      }).addTo(this.map);

      L.control.scale({ imperial: false }).addTo(this.map);

      // Subscribe to hotspots and update map
      const hotspotSub = this.hotspots$.subscribe(hotspots => {
        this.updateHotspotMap(hotspots);
      });
      this.subscriptions.push(hotspotSub);

    } catch (error) {
      console.error('Error initializing hotspot map:', error);
    }
  }

  private updateHotspotMap(hotspots: CrimeHotspot[]) {
    // Clear existing markers
    this.hotspotMarkers.forEach(marker => this.map.removeLayer(marker));
    this.hotspotMarkers = [];

    hotspots.forEach(hotspot => {
      const icon = this.getHotspotIcon(hotspot.riskLevel);
      const marker = L.marker(hotspot.centroid, { icon })
        .bindPopup(this.createHotspotPopup(hotspot))
        .addTo(this.map);

      this.hotspotMarkers.push(marker);
    });

    // Fit map to show all hotspots if there are any
    if (hotspots.length > 0 && this.hotspotMarkers.length > 0) {
      const group = new (L as any).featureGroup(this.hotspotMarkers);
      this.map.fitBounds(group.getBounds().pad(0.1));
    }
  }

  private getHotspotIcon(riskLevel: string): L.Icon {
    const colors = {
      'High': '#dc2626',    // red-600
      'Medium': '#d97706',  // amber-600
      'Low': '#16a34a'      // green-600
    };

    const color = colors[riskLevel as keyof typeof colors] || '#6b7280';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 24 24">
      <path fill="${color}" stroke="#000" stroke-width="1.6" stroke-linejoin="round" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"/>
      <circle cx="12" cy="9.2" r="3.2" fill="#fff" stroke="#000" stroke-width="1"/>
      <text x="12" y="10" text-anchor="middle" font-size="8" font-weight="bold" fill="#000">${riskLevel[0]}</text>
    </svg>`;
    const url = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);

    return L.icon({
      iconUrl: url,
      iconSize: [32, 40],
      iconAnchor: [16, 40],
      popupAnchor: [0, -40]
    });
  }

  private createHotspotPopup(hotspot: CrimeHotspot): string {
    const crimeTypes = hotspot.reports.reduce((acc: { [key: string]: number }, report) => {
      acc[report.crimeType] = (acc[report.crimeType] || 0) + 1;
      return acc;
    }, {});

    const topCrimes = Object.entries(crimeTypes)
      .sort(([, a], [, b]) => (b as number) - (a as number))
      .slice(0, 3)
      .map(([type, count]) => `${this.getCrimeTypeLabel(type)}: ${count}`)
      .join('<br>');

    return `
      <div style="min-width: 250px; padding: 8px;">
        <div style="background: ${this.getRiskColor(hotspot.riskLevel)}; color: white; padding: 6px 12px; border-radius: 6px; font-size: 14px; font-weight: bold; margin-bottom: 8px; text-align: center;">
          ${hotspot.riskLevel} Risk Hotspot
        </div>
        <h3 style="margin: 0 0 8px 0; font-size: 14px;">Location: ${hotspot.centroid[0].toFixed(4)}, ${hotspot.centroid[1].toFixed(4)}</h3>
        <p style="margin: 0 0 6px 0; font-size: 12px;"><strong>Total Reports:</strong> ${hotspot.reports.length}</p>
        <p style="margin: 0 0 6px 0; font-size: 12px;"><strong>Severity Score:</strong> ${hotspot.severityScore.toFixed(1)}</p>
        <div style="margin: 8px 0; padding: 6px; background: #f3f4f6; border-radius: 4px; font-size: 11px;">
          <strong>Top Crime Types:</strong><br>${topCrimes}
        </div>
        <div style="margin-top: 8px; padding: 6px; background: #fef3c7; border-radius: 4px; font-size: 11px;">
          <strong>Recommendation:</strong><br>${hotspot.suggestions[0] || 'Monitor area regularly'}
        </div>
      </div>
    `;
  }

  private getRiskColor(riskLevel: string): string {
    switch (riskLevel) {
      case 'High': return '#dc2626';
      case 'Medium': return '#d97706';
      case 'Low': return '#16a34a';
      default: return '#6b7280';
    }
  }

  private loadAnalyticsData() {
    // Data is loaded via observables
  }

  getRiskBadgeColor(riskLevel: string): string {
    switch (riskLevel) {
      case 'High': return 'danger';
      case 'Medium': return 'warning';
      case 'Low': return 'success';
      default: return 'medium';
    }
  }

  getTrendIcon(trend: string): string {
    switch (trend) {
      case 'increasing': return 'trending-up';
      case 'decreasing': return 'trending-down';
      default: return 'remove';
    }
  }

  getTrendColor(trend: string): string {
    switch (trend) {
      case 'increasing': return 'danger';
      case 'decreasing': return 'success';
      default: return 'medium';
    }
  }
}
