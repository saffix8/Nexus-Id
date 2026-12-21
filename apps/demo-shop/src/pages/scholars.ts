import { mountSite } from "../site";
import { mountScenario, type ScenarioConfig } from "../scenario";

mountSite("scholars");

const config: ScenarioConfig = {
  "scenario": "scholars",
  "pickerLabel": "Scholarship tier",
  "summaryTitle": "Award",
  "actionLabel": "Claim scholarship",
  "actionHint": "Prove you meet the tier to claim it.",
  "unlockedHint": "Eligibility confirmed. You can claim the award.",
  "verifiedBanner": "Tier confirmed \u00b7 CGPA not shared",
  "done": {
    "title": "Scholarship awarded",
    "body": "Award reference {ref}. You qualified for this tier without revealing your CGPA."
  },
  "options": [
    {
      "predicate": "CGPA_AT_LEAST_2_0",
      "title": "Foundation Award",
      "detail": "CGPA 2.0 or higher \u00b7 10% tuition",
      "ask": "Meridian Scholars wants to confirm your CGPA is at least 2.0.",
      "summary": [
        [
          "Tier",
          "Foundation"
        ],
        [
          "Benefit",
          "10% tuition",
          true
        ]
      ]
    },
    {
      "predicate": "CGPA_AT_LEAST_3_0",
      "title": "Merit Award",
      "detail": "CGPA 3.0 or higher \u00b7 25% tuition",
      "ask": "Meridian Scholars wants to confirm your CGPA is at least 3.0.",
      "summary": [
        [
          "Tier",
          "Merit"
        ],
        [
          "Benefit",
          "25% tuition",
          true
        ]
      ]
    },
    {
      "predicate": "CGPA_AT_LEAST_3_5",
      "title": "Distinction Award",
      "detail": "CGPA 3.5 or higher \u00b7 50% tuition",
      "ask": "Meridian Scholars wants to confirm your CGPA is at least 3.5.",
      "summary": [
        [
          "Tier",
          "Distinction"
        ],
        [
          "Benefit",
          "50% tuition",
          true
        ]
      ]
    }
  ]
};

mountScenario(config);
