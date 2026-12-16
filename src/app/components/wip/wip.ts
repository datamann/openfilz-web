import {Component} from '@angular/core';
import {MatIconModule} from '@angular/material/icon';
import { ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-wip',
  standalone: true,
  imports: [MatIconModule],
  templateUrl: './wip.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './wip.css'
})
export class WipComponent {

}
