import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from "@angular/common/http";
import {Observable, throwError} from "rxjs";
import {catchError} from "rxjs/operators";
import {Router} from "@angular/router";
import {Injectable} from "@angular/core";
import {showToast} from "../logger/notification-toast.service";

@Injectable()
export class HttpErrorInterceptor implements HttpInterceptor {
  constructor(private router: Router) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.error instanceof ErrorEvent) {
          const msg = `Client failed to make request: ${error.error.message}`;
          console.error(msg);
          showToast(msg, "error");
        } else {
          const msg = `Backend error: ${error.status}`;
          console.error(msg);
          showToast(msg, "error");
          if (request.url.includes("/snapshot")) {
            return throwError(() => error);
          }
          switch (error.status) {
            case 401:
              this.router.navigateByUrl("/401");
              break;
            case 403:
              this.router.navigateByUrl("/403");
              break;
            case 404:
              this.router.navigateByUrl("/404");
              break;
            case 409:
              this.router.navigateByUrl("/409");
              break;
            default:
              this.router.navigateByUrl("/error");
              break;
          }
        }
        return throwError(() => error);
      }),
    );
  }
}
