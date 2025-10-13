import { Component, OnInit, OnDestroy, AfterViewInit, ViewChild, ElementRef } from '@angular/core';
import { FirebaseService, CrimeReport } from '../../services/firebase.service';
import { Subscription } from 'rxjs';
import { Chart, ChartType } from 'chart.js/auto';

@Component({
  selector: 'app-analytics',
  templateUrl: './analytics.page.html',
  styleUrls: ['./analytics.scss'],
  standalone: false,
})
export class StatsPage implements OnInit, OnDestroy, AfterViewInit {
  isLoading = true;
  reports: CrimeReport[] = [];
  private reportsSubscription?: Subscription;

  @ViewChild('weeklyCanvas', { static: false }) weeklyCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('crimeCanvas', { static: false }) crimeCanvas!: ElementRef<HTMLCanvasElement>;

  private weeklyChart?: Chart;
  private crimeChart?: Chart;

  // Crime Type Distribution data
  crimeTypeStats: { name: string; count: number; percentage: number }[] = [];

  notoriousDay: string = 'Thursday';

  constructor(private firebaseService: FirebaseService) {}

  async ngOnInit() {
    this.subscribeToReports();
  }

  ngAfterViewInit() {
    // Charts will be created after data is loaded
  }

  ngOnDestroy() {
    if (this.reportsSubscription) {
      this.reportsSubscription.unsubscribe();
    }
    if (this.weeklyChart) {
      this.weeklyChart.destroy();
    }
    if (this.crimeChart) {
      this.crimeChart.destroy();
    }
  }

  private subscribeToReports() {
    this.reportsSubscription = this.firebaseService.getReports().subscribe(reports => {
      console.log('Analytics Dashboard - Received reports:', reports);
      console.log('Analytics Dashboard - Number of reports:', reports.length);
      if (reports.length > 0) {
        console.log('Analytics Dashboard - First report crimeType:', reports[0].crimeType);
        console.log('Analytics Dashboard - All crime types:', reports.map(r => r.crimeType));
      }
      this.reports = reports;
      this.updateCrimeTypeStats();
      this.createCharts();
      this.isLoading = false;
    });
  }

  async doRefresh(event: any) {
    // Refresh data
    this.isLoading = true;
    setTimeout(() => {
      this.updateCrimeTypeStats();
      this.createCharts();
      this.isLoading = false;
      event.target.complete();
    }, 1000);
  }

  private updateCrimeTypeStats() {
    // Define crime type mappings
    const crimeTypeMappings: { [key: string]: string } = {
      'theft': 'Theft / Larceny',
      'robbery': 'Robbery',
      'assault': 'Assault / Battery',
      'burglary': 'Burglary / Breaking & Entering',
      'vandalism': 'Vandalism / Property Damage',
      'drug': 'Drug-related Activity',
      'fraud': 'Fraud / Scam',
      'harassment': 'Harassment / Stalking',
      'suspicious': 'Suspicious Activity',
      'other': 'Other'
    };

    const crimeTypeCounts: { [key: string]: number } = {};

    // Initialize counts
    Object.values(crimeTypeMappings).forEach(label => {
      crimeTypeCounts[label] = 0;
    });

    // Count reports by crime type
    this.reports.forEach(report => {
      const crimeType = report.crimeType.toLowerCase();
      const mappedType = crimeTypeMappings[crimeType] || this.mapCrimeType(crimeType);
      if (crimeTypeCounts.hasOwnProperty(mappedType)) {
        crimeTypeCounts[mappedType]++;
      } else {
        crimeTypeCounts['Other']++;
      }
    });

    // Calculate percentages and create stats array
    const total = this.reports.length;
    this.crimeTypeStats = Object.entries(crimeTypeCounts)
      .filter(([_, count]) => count > 0)
      .map(([name, count]) => ({
        name,
        count,
        percentage: total > 0 ? Math.round((count / total) * 100) : 0
      }))
      .sort((a, b) => b.count - a.count); // Sort by count descending
  }

  private mapCrimeType(crimeType: string): string {
    const lowerCrimeType = crimeType.toLowerCase();
    if (lowerCrimeType.includes('theft') || lowerCrimeType.includes('larceny')) {
      return 'Theft / Larceny';
    } else if (lowerCrimeType.includes('robbery')) {
      return 'Robbery';
    } else if (lowerCrimeType.includes('assault') || lowerCrimeType.includes('battery')) {
      return 'Assault / Battery';
    } else if (lowerCrimeType.includes('burglary') || lowerCrimeType.includes('breaking')) {
      return 'Burglary / Breaking & Entering';
    } else if (lowerCrimeType.includes('vandalism') || lowerCrimeType.includes('damage')) {
      return 'Vandalism / Property Damage';
    } else if (lowerCrimeType.includes('drug')) {
      return 'Drug-related Activity';
    } else if (lowerCrimeType.includes('fraud') || lowerCrimeType.includes('scam')) {
      return 'Fraud / Scam';
    } else if (lowerCrimeType.includes('harassment') || lowerCrimeType.includes('stalking')) {
      return 'Harassment / Stalking';
    } else if (lowerCrimeType.includes('suspicious')) {
      return 'Suspicious Activity';
    } else {
      return 'Other';
    }
  }

  private createCharts() {
    if (!this.weeklyCanvas || !this.crimeCanvas) return;

    // Destroy existing charts
    if (this.weeklyChart) {
      this.weeklyChart.destroy();
    }
    if (this.crimeChart) {
      this.crimeChart.destroy();
    }

    // Create Weekly Chart
    this.createWeeklyChart();

    // Create Crime Type Distribution Chart (Bar Chart)
    this.createCrimeTypeChart();
  }

  private createWeeklyChart() {
    const ctx = this.weeklyCanvas.nativeElement.getContext('2d');
    if (!ctx) return;

    // Initialize counts for each day
    const dayCounts = [0, 0, 0, 0, 0, 0, 0]; // Mon to Sun
    let maxCount = 0;
    let notoriousDayIndex = 0;

    // Count reports by day of week
    this.reports.forEach(report => {
      const reportDate = new Date(report.timestamp);
      const dayOfWeek = reportDate.getDay(); // 0 = Sunday, 1 = Monday, etc.

      // Convert to Monday-first (0 = Monday, 6 = Sunday)
      const mondayFirstIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
      dayCounts[mondayFirstIndex]++;

      // Track the day with most reports
      if (dayCounts[mondayFirstIndex] > maxCount) {
        maxCount = dayCounts[mondayFirstIndex];
        notoriousDayIndex = mondayFirstIndex;
      }
    });

    const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    this.weeklyChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        datasets: [{
          label: 'Reports',
          data: dayCounts,
          backgroundColor: dayCounts.map((_, index) =>
            index === notoriousDayIndex ? '#FF6384' : '#36A2EB'
          ),
          borderColor: dayCounts.map((_, index) =>
            index === notoriousDayIndex ? '#FF6384' : '#36A2EB'
          ),
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false
          },
          title: {
            display: true,
            text: 'Weekly Reports',
            font: {
              size: 16,
              weight: 'bold'
            }
          },
          subtitle: {
            display: true,
            text: `Notorious Day: ${dayNames[notoriousDayIndex]}`,
            font: {
              size: 12,
              style: 'italic'
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            title: {
              display: true,
              text: 'Report Count'
            },
            ticks: {
              precision: 0
            }
          },
          x: {
            title: {
              display: true,
              text: 'Day of Week'
            }
          }
        }
      }
    });
  }

  private createCrimeTypeChart() {
    const ctx = this.crimeCanvas.nativeElement.getContext('2d');
    if (!ctx) return;

    this.crimeChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: this.crimeTypeStats.map(stat => stat.name),
        datasets: [{
          label: 'Reports',
          data: this.crimeTypeStats.map(stat => stat.count),
          backgroundColor: [
            '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF',
            '#FF9F40', '#FF6384', '#C9CBCF', '#4BC0C0', '#FF6384'
          ],
          borderColor: [
            '#FF6384', '#36A2EB', '#FFCE56', '#4BC0C0', '#9966FF',
            '#FF9F40', '#FF6384', '#C9CBCF', '#4BC0C0', '#FF6384'
          ],
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false
          },
          title: {
            display: true,
            text: 'Crime Type Distribution',
            font: {
              size: 16,
              weight: 'bold'
            }
          },
          tooltip: {
            callbacks: {
              label: (context: any) => {
                const stat = this.crimeTypeStats[context.dataIndex];
                return `${stat.name}: ${stat.count} (${stat.percentage}%)`;
              }
            }
          }
        },
        scales: {
          y: {
            beginAtZero: true,
            title: {
              display: true,
              text: 'Report Count'
            },
            ticks: {
              precision: 0
            }
          },
          x: {
            title: {
              display: true,
              text: 'Crime Type'
            },
            ticks: {
              maxRotation: 45,
              minRotation: 45
            }
          }
        }
      }
    });
  }
}
