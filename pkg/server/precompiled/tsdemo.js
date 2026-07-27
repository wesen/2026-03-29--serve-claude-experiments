import React from "react";
import { useState } from "react";
function Tsdemo() {
  const [count, setCount] = useState(0);
  const start = 0;
  return /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "sans-serif", textAlign: "center", paddingTop: 100 } }, /* @__PURE__ */ React.createElement("h1", null, "Count: ", count), /* @__PURE__ */ React.createElement(
    "button",
    {
      onClick: () => setCount((c) => c + 1),
      style: { fontSize: 20, padding: "8px 24px" }
    },
    "Increment"
  ));
}
const __artifactDefault = Tsdemo;
import { createRoot as __artifactCreateRoot } from "react-dom/client";
import * as __artifactReactNS from "react";
const __artifactRoot = __artifactCreateRoot(document.getElementById("root"));
__artifactRoot.render(__artifactReactNS.createElement(__artifactDefault));
