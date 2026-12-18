import {Injectable, inject} from "@angular/core";
import {SbbNotificationToast, SbbNotificationType} from "@sbb-esta/angular/notification-toast";
import {Subject} from "rxjs";

const toasts = new Subject<{msg: string; type: SbbNotificationType}>();

function logToConsole(msg: string, type: SbbNotificationType) {
  switch (type) {
    case "info-light":
    case "info":
      console.info(msg);
      break;
    case "error":
      console.error(msg);
      break;
    case "warn":
      console.warn(msg);
      break;
    case "success":
      console.log(msg);
      break;
  }
}

export function logAndShowToast(msg: string, type: SbbNotificationType) {
  logToConsole(msg, type);

  toasts.next({msg, type});
}

/** Shows the toasts requested through logAndShowToast. */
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
