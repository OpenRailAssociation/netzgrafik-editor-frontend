import {ThemeRegistration} from "./theme-registration";
import {StaticDomTags} from "../editor-main-view/data-views/static.dom.tags";

export class ThemeBase {
  themeRegistration: ThemeRegistration;
  backgroundColor: string;
  backgroundStreckengraphikColor: string;
  isDark = false;

  constructor(
    themeReference: ThemeRegistration,
    backgroundColor = "whitesmoke",
    backgroundStreckengraphikColor = "white",
    isDark = false,
  ) {
    this.themeRegistration = themeReference;
    this.backgroundColor = backgroundColor;
    this.backgroundStreckengraphikColor = backgroundStreckengraphikColor;
    this.isDark = isDark;
    const corridorColors =
      themeReference === ThemeRegistration.ThemeFachPrint
        ? {
            drawNode: "#d9d9d9",
            drawNodeOutline: "#606060",
            track1: "#c5c5c5",
            track2: "#a3a3a3",
            track4: "#7d7d7d",
            trackBandOpacity: "0.58",
          }
        : isDark
          ? {
              drawNode: "#536d7d",
              drawNodeOutline: "#9bb2c0",
              track1: "#666666",
              track2: "#707070",
              track4: "#7d7d7d",
              trackBandOpacity: "0.29",
            }
          : {
              drawNode: "#afc7d6",
              drawNodeOutline: "#647f91",
              track1: "#a9c3d7",
              track2: "#bdd3e3",
              track4: "#d0e0ec",
              trackBandOpacity: "0.29",
            };
    ThemeBase.setColors([
      ...ThemeBase.getGlobalColors(backgroundColor, backgroundStreckengraphikColor),
      `COLOR_DRAWNODE: ${corridorColors.drawNode}`,
      `COLOR_DRAWNODE_OUTLINE: ${corridorColors.drawNodeOutline}`,
      `COLOR_CORRIDOR_1: ${corridorColors.track1}`,
      `COLOR_CORRIDOR_2: ${corridorColors.track2}`,
      `COLOR_CORRIDOR_4: ${corridorColors.track4}`,
      `COLOR_CORRIDOR_BAND_OPACITY: ${corridorColors.trackBandOpacity}`,
    ]);
  }

  static getGlobalColors(
    backgroundColor = "whitesmoke",
    backgroundStreckengraphikColor = "white",
  ): string[] {
    return [
      "COLOR_Default: rgb(118, 118, 118)",
      "COLOR_Focus: rgb(0, 0, 0)",
      "COLOR_Muted: rgb(220, 220, 220)",
      "COLOR_Warning: rgb(253, 207, 73)",

      "COLOR_Warning_BACKGROUND: #fff7eb",
      "COLOR_BACKGROUND: " + backgroundColor,
      "COLOR_STRECKENGRAPHIK_BACKGROUND: " + backgroundStreckengraphikColor,
      "COLOR_MUTED_SILVER: #DCDCDC",

      "COLOR_TRAINRUN_SECTION: rgb(192, 192, 192)",
      "COLOR_TRAINRUN_SECTION_HOVER: rgb(128, 128, 128)",

      "COLOR_TRAINRUN_TRANSITION: rgb(192, 192, 192)",
      "COLOR_TRAINRUN_TRANSITION_HOVER: rgb(128, 128, 128)",
    ];
  }

  static setUIColors(colorStrings: string[]) {
    ThemeBase.setColors(colorStrings, StaticDomTags.TAG_UI_DIALOG + "_");
  }

  static setRenderingColors(colorStrings: string[]) {
    ThemeBase.setColors(colorStrings);
  }

  private static setColors(colorStrings: string[], colorPrefix = "") {
    for (const colorString of colorStrings) {
      const keyValue = colorString.split(":");
      document.documentElement.style.setProperty("--" + colorPrefix + keyValue[0], keyValue[1]);
    }
  }
}
