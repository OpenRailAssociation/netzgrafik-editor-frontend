import {Injectable} from "@angular/core";
import {registerLocaleData} from "@angular/common";
import {loadTranslations} from "@angular/localize";
import {Subject} from "rxjs";

type NestedTranslations = {[key: string]: string | NestedTranslations};

@Injectable({
  providedIn: "root",
})
export class I18nService {
  readonly allowedLanguages = ["en", "fr", "de"];
  private currentLanguage: string = this.getLanguageFromStorage() || this.detectNavigatorLanguage();
  private readonly translationsChangedSubject = new Subject<string>();
  readonly translationsChanged = this.translationsChangedSubject.asObservable();
  translations: Record<string, string> = {};

  get language(): string {
    return this.currentLanguage;
  }

  async setLanguage(language?: string) {
    if (language && this.allowedLanguages.includes(this.language)) {
      this.setLanguageToStorage(language);
      this.currentLanguage = language;
    }

    const languageToLoad = this.language;
    const languageModule = await import(`./locale.${languageToLoad}.js`);
    if (languageToLoad !== this.language) return;
    registerLocaleData(languageModule.default);

    await this.loadTranslations(languageToLoad);
  }

  private setLanguageToStorage(language: string) {
    localStorage.setItem("i18nLng", language);
  }

  private getLanguageFromStorage(): string | null {
    const lang = localStorage.getItem("i18nLng");
    return lang && this.allowedLanguages.includes(lang) ? lang : null;
  }

  private detectNavigatorLanguage(): string {
    const navigatorLanguage = navigator.language.slice(0, 2);
    return this.allowedLanguages.includes(navigatorLanguage)
      ? navigatorLanguage
      : this.allowedLanguages[0];
  }

  async loadTranslations(language = this.language) {
    const languageTranslationsModule = await import(`../../../assets/i18n/${language}.json`);
    if (language !== this.language) return;

    this.translations = this.flattenTranslations(languageTranslationsModule.default);
    loadTranslations(this.translations);
    this.translationsChangedSubject.next(language);
  }

  // Helper function to flatten nested translations
  // nested JSON :
  // {
  //   "app": {
  //     "login": "Login",
  //     "models": {...}
  //   }
  // }
  // flattened JSON :
  // {
  //   "app.login": "Login",
  //   "app.models...": ...,
  //   "app.models...": ...
  // }
  private flattenTranslations(translations: NestedTranslations): Record<string, string> {
    const flattenedTranslations: Record<string, string> = {};

    function flatten(obj: NestedTranslations, prefix = "") {
      for (const key in obj) {
        if (typeof obj[key] === "string") {
          flattenedTranslations[prefix + key] = obj[key];
        } else if (typeof obj[key] === "object") {
          flatten(obj[key], prefix + key + ".");
        }
      }
    }

    flatten(translations);
    return flattenedTranslations;
  }

  // Used for the pipe and allowing parameters
  translate(key: string, params?: Record<string, string>): string {
    let translation = this.translations[key] || key;

    if (params) {
      Object.keys(params).forEach((param) => {
        translation = translation.replace(`{$${param}}`, params[param]);
      });
    }

    return translation;
  }
}
