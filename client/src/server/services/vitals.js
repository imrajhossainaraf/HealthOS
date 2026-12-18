import "server-only";

export function classifyVital(v) {
  if (v.type === "bp") {
    const sys = Number(v.systolic);
    const dia = Number(v.diastolic);
    if (sys >= 160 || dia >= 100 || sys < 80 || dia < 50) {
      return {
        risk: "high",
        riskReason:
          sys >= 160 || dia >= 100
            ? `Severe high blood pressure (${sys}/${dia} mmHg)`
            : `Critically low blood pressure (${sys}/${dia} mmHg)`,
      };
    }
    if (sys >= 130 || dia >= 85) {
      return {
        risk: "elevated",
        riskReason: `Elevated blood pressure (${sys}/${dia} mmHg)`,
      };
    }
    return { risk: "normal", riskReason: "" };
  }

  const val = Number(v.value);
  const unit = (v.unit || "").toLowerCase();

  if (v.type === "sugar") {
    const isMmol = unit.includes("mmol") || (!unit.includes("mg") && val < 35);
    if (isMmol) {
      if (val >= 14.0 || val < 3.5) {
        return {
          risk: "high",
          riskReason:
            val < 3.5
              ? `Low blood sugar (${val} mmol/L)`
              : `Very high blood sugar (${val} mmol/L)`,
        };
      }
      if (val >= 10.0 || (v.context === "fasting" && val >= 7.0)) {
        return { risk: "elevated", riskReason: `Elevated blood sugar (${val} mmol/L)` };
      }
    } else {
      if (val >= 250 || val < 65) {
        return {
          risk: "high",
          riskReason:
            val < 65
              ? `Low blood sugar (${val} mg/dL)`
              : `Very high blood sugar (${val} mg/dL)`,
        };
      }
      if (val >= 180 || (v.context === "fasting" && val >= 126)) {
        return { risk: "elevated", riskReason: `Elevated blood sugar (${val} mg/dL)` };
      }
    }
    return { risk: "normal", riskReason: "" };
  }

  if (v.type === "spo2") {
    if (val < 90) return { risk: "high", riskReason: `Low oxygen saturation (${val}%)` };
    if (val < 95)
      return { risk: "elevated", riskReason: `Borderline oxygen saturation (${val}%)` };
    return { risk: "normal", riskReason: "" };
  }

  if (v.type === "temp") {
    const isCelsius = unit.includes("c") || (!unit.includes("f") && val < 45);
    if (isCelsius ? val >= 39.2 : val >= 102.5) {
      return { risk: "high", riskReason: `High fever (${val}°${isCelsius ? "C" : "F"})` };
    }
    if (isCelsius ? val >= 37.6 : val >= 99.6) {
      return {
        risk: "elevated",
        riskReason: `Mild fever (${val}°${isCelsius ? "C" : "F"})`,
      };
    }
    return { risk: "normal", riskReason: "" };
  }

  if (v.type === "hr") {
    if (val >= 130 || val < 45)
      return { risk: "high", riskReason: `Abnormal resting heart rate (${val} bpm)` };
    if (val >= 105 || val < 55)
      return { risk: "elevated", riskReason: `Out-of-range heart rate (${val} bpm)` };
    return { risk: "normal", riskReason: "" };
  }

  return { risk: "normal", riskReason: "" };
}

export function defaultUnit(type, unit) {
  if (unit) return unit;
  return (
    { bp: "mmHg", sugar: "mmol/L", temp: "°F", spo2: "%", hr: "bpm", weight: "kg" }[
      type
    ] || ""
  );
}

export function vitalToClient(row) {
  return {
    id: row._id?.toString(),
    memberId: row.memberId || "self",
    type: row.type,
    systolic: row.systolic ?? null,
    diastolic: row.diastolic ?? null,
    value: row.value ?? null,
    unit: row.unit || "",
    context: row.context || "resting",
    note: row.note || "",
    risk: row.risk || "normal",
    riskReason: row.riskReason || "",
    recordedAt:
      row.recordedAt instanceof Date ? row.recordedAt.toISOString() : row.recordedAt,
  };
}
