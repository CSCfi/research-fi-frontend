import { Component, OnInit, output, TemplateRef } from '@angular/core';
import { TermsApprovalService } from '@mydata/services/terms-approval.service';
import { CommonStrings } from '@mydata/constants/strings';
import { DialogComponent } from '../../../../shared/components/dialog/dialog.component';

import { PrimaryActionButtonComponent } from '../../../../shared/components/buttons/primary-action-button/primary-action-button.component';
import { MyDataTerms } from '../../mydata-terms/mydata-terms.component';
import { FormsModule } from '@angular/forms';
import { MatCheckbox } from '@angular/material/checkbox';

@Component({
    selector: 'app-service-terms',
    templateUrl: './service-terms.component.html',
    styleUrls: ['./service-terms.component.scss'],
    imports: [
    MatCheckbox,
    FormsModule,
    MyDataTerms,
    PrimaryActionButtonComponent,
    DialogComponent
]
})
export class ServiceTermsComponent implements OnInit {
  // Emitted when both terms are approved and the user continues to ORCID
  accepted = output<void>();

  dialogTitle: string;
  termsApproved = false;
  personalDataHandlingApproved = false;

  terms_of_use_title = $localize`:@@terms_of_use_title:Hyväksy käyttöehdot`;
  terms_of_use_text1 = $localize`:@@terms_of_use_text1:Sinulla ei ole vielä profiilia. Aloita profiilin luominen hyväksymällä palvelun käyttöehdot.`;
  checkbox_text1 = $localize`:@@i_have_read_and_accepted_checkbox1_and_2_text1:Olen lukenut ja hyväksynyt`;
  checkbox1_text2 = $localize`:@@i_have_read_and_accepted_checkbox1_text2:palvelun käyttöehdot`;
  checkbox2_text2 = $localize`:@@i_have_read_and_accepted_checkbox2_text2:henkilötietojen käsittelyn ehdot`;
  orcid_authetication_button_text = $localize`:@@orcid_authetication_button_text:ORCID-tunnistautuminen`;

  showDialog: boolean;
  dialogTemplate: TemplateRef<any>;
  dialogActions = [
    { label: $localize`:@@close:Sulje`, primary: true, method: 'close' },
  ];

  termsForTool = CommonStrings.termsForTool;
  processingOfPersonalData = CommonStrings.processingOfPersonalData;

  constructor(private termsApprovalService: TermsApprovalService) {}

  ngOnInit(): void {
    if (this.termsApprovalService.approved()) {
      this.termsApproved = true;
      this.personalDataHandlingApproved = true;
    }
  }

  onApprovalChange(terms: boolean, personalDataHandling: boolean) {
    this.termsApproved = terms;
    this.personalDataHandlingApproved = personalDataHandling;
    const approved = terms && personalDataHandling;
    // The stepper follows the approval through the service
    this.termsApprovalService.setApproved(approved);
  }

  continue() {
    if (this.termsApproved && this.personalDataHandlingApproved) {
      this.accepted.emit();
    }
  }

  openDialog(title, template) {
    this.dialogTitle = title;
    this.showDialog = true;
    this.dialogTemplate = template;
  }
}
