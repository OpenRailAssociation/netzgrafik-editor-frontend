import {Injectable, inject} from "@angular/core";
import {SbbNotificationToast, SbbNotificationType} from "@sbb-esta/angular/notification-toast";
import {Subject} from "rxjs";

const toasts = new Subject<{msg: string; type: SbbNotificationType}>();

export function showToast(msg: string, type: SbbNotificationType) {
  toasts.next({msg, type});
}

/** Shows the toasts requested through showToast. */
@Injectable({providedIn: "root"})
export class NotificationToastService {
  duration = 3000;

  private notification = inject(SbbNotificationToast);

  constructor() {
    toasts.subscribe(({msg, type}) =>
      this.notification.open(msg, {duration: this.duration, type, verticalPosition: "top"}),
    );
  }
}
