import { Injectable, Injector, runInInjectionContext } from '@angular/core';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { Observable, firstValueFrom } from 'rxjs';

export interface CrimeReport {
  id?: string;
  crimeType: string;
  date: string;
  time: string;
  location: string;
  description: string;
  reporterName: string;
  contactNumber: string;
  anonymous: boolean;
  lat?: number;
  lng?: number;
  status: 'pending' | 'verified' | 'rejected' | 'investigating';
  timestamp: string;
  verifiedAt?: string;
  verifiedBy?: string;
  rejectionReason?: string;
}

@Injectable({
  providedIn: 'root'
})
export class FirebaseService {
  constructor(private injector: Injector) {}

  private get firestore(): AngularFirestore {
    return this.injector.get(AngularFirestore);
  }

  // Get all reports with real-time updates
  getReports(): Observable<CrimeReport[]> {
    return this.firestore.collection<CrimeReport>('reports', ref =>
      ref.orderBy('timestamp', 'desc')
    ).valueChanges({ idField: 'id' });
  }

  // Get reports by status
  getReportsByStatus(status: string): Observable<CrimeReport[]> {
    return this.firestore.collection<CrimeReport>('reports', ref =>
      ref.where('status', '==', status).orderBy('timestamp', 'desc')
    ).valueChanges({ idField: 'id' });
  }

  // Add new report
  async addReport(report: CrimeReport): Promise<void> {
    return runInInjectionContext(this.injector, async () => {
      try {
        const id = this.firestore.createId();
        const reportWithId = { ...report, id, status: 'pending', timestamp: new Date().toISOString() };
        console.log('Attempting to save report:', reportWithId);
        await this.firestore.collection('reports').doc(id).set(reportWithId);
        console.log('Report saved successfully with ID:', id);
      } catch (error) {
        console.error('Firebase save error:', error);
        throw error;
      }
    });
  }

  // Update report status (for admin verification)
  async updateReportStatus(id: string, status: 'verified' | 'rejected' | 'investigating', adminId: string, rejectionReason?: string): Promise<void> {
    return runInInjectionContext(this.injector, async () => {
      const updateData: any = {
        status,
        verifiedAt: new Date().toISOString(),
        verifiedBy: adminId
      };

      if (status === 'rejected' && rejectionReason) {
        updateData.rejectionReason = rejectionReason;
      }

      await this.firestore.collection('reports').doc(id).update(updateData);
    });
  }

  // Delete report (for admin)
  async deleteReport(id: string): Promise<void> {
    return runInInjectionContext(this.injector, async () => {
      await this.firestore.collection('reports').doc(id).delete();
    });
  }

  // Get report statistics
  async getReportStats(): Promise<any> {
    return runInInjectionContext(this.injector, async () => {
      try {
        // Use firstValueFrom to properly handle the observable
        const snapshot = await firstValueFrom(this.firestore.collection<CrimeReport>('reports').snapshotChanges());
        const data = snapshot?.map(action => {
          const data = action.payload.doc.data() as CrimeReport;
          const id = action.payload.doc.id;
          return { id, ...data };
        }) || [];

        const total = data.length;
        const verified = data.filter(r => r.status === 'verified').length;
        const pending = data.filter(r => r.status === 'pending').length;
        const rejected = data.filter(r => r.status === 'rejected').length;
        const investigating = data.filter(r => r.status === 'investigating').length;

        // Crime type distribution
        const crimeTypes: { [key: string]: number } = {};
        data.forEach(report => {
          crimeTypes[report.crimeType] = (crimeTypes[report.crimeType] || 0) + 1;
        });

        // Recent reports (last 7 days)
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        const recent = data.filter(r => new Date(r.timestamp) >= weekAgo).length;

        return {
          total,
          verified,
          pending,
          rejected,
          investigating,
          crimeTypes,
          recent
        };
      } catch (error) {
        console.error('Error getting report stats:', error);
        return {
          total: 0,
          verified: 0,
          pending: 0,
          rejected: 0,
          crimeTypes: {},
          recent: 0
        };
      }
    });
  }
}
