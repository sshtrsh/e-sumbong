import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { RouterModule } from '@angular/router';
import { StatsPage } from './analytics.page';
import { FirebaseService } from '../../services/firebase.service';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    RouterModule.forChild([
      {
        path: '',
        component: StatsPage
      }
    ])
  ],
  declarations: [StatsPage],
  providers: [FirebaseService]
})
export class AnalyticsPageModule {}
