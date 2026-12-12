import { HttpInterceptorFn } from '@angular/common/http';
import { API_BASE_URL } from './auth.service';

export const csrfInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(API_BASE_URL)) return next(request);

  let apiRequest = request.clone({ withCredentials: true });
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const cookie = typeof document === 'undefined'
      ? undefined
      : document.cookie.split('; ').find((part) => part.startsWith('XSRF-TOKEN='));
    if (cookie) {
      apiRequest = apiRequest.clone({
        setHeaders: { 'X-XSRF-TOKEN': decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) },
      });
    }
  }
  return next(apiRequest);
};
