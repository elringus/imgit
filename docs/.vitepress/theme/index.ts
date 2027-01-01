import DefaultTheme from "vitepress/theme-without-fonts";
import "./style.css";

// VitePress skips transformIndexHtml during builds:
// https://github.com/vuejs/vitepress/issues/3314
import "imgit/client";
import "imgit/client/youtube";

// https://vitepress.dev/guide/extending-default-theme
export default { extends: { Layout: DefaultTheme.Layout } };
