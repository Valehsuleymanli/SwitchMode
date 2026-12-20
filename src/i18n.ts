import az from "./locales/az.json";
import en from "./locales/en.json";

export type Language = "az" | "en";

const dictionaries: Record<Language, Record<string, unknown>> = {
  az,
  en,
};

export function createTranslator(lang: Language) {
  const dict = dictionaries[lang] ?? dictionaries.az;

  return function t(
    key: string,
    params?: Record<string, string | number>
  ): string {
    const parts = key.split(".");
    let current: unknown = dict;

    for (const part of parts) {
      if (current && typeof current === "object" && part in current) {
        current = (current as Record<string, unknown>)[part];
      } else {
        return key;
      }
    }

    let text = typeof current === "string" ? current : key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
      }
    }
    return text;
  };
}
