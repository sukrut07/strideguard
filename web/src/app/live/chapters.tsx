import { type LiveData, type Section, trialSection, result } from "./book";
import { tasks, source } from "./engine";

const links = [
  [
    "CDC · Timed Up and Go",
    "https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-TUG-508.pdf",
  ],
  ["CDC · 30-second chair stand", source],
  [
    "CDC · Four-stage balance",
    "https://www.cdc.gov/steadi/media/pdfs/STEADI-Assessment-4Stage-508.pdf",
  ],
  ["CDC · Fall prevention", "https://www.cdc.gov/falls/prevention/"],
  [
    "WHO · Physical activity",
    "https://www.who.int/europe/news-room/fact-sheets/item/physical-activity",
  ],
  [
    "WHO · Healthy diet",
    "https://www.who.int/en/news-room/fact-sheets/detail/healthy-diet",
  ],
  ["NHS · Joint pain", "https://www.nhs.uk/symptoms/joint-pain/"],
  ["NHS · Chest pain", "https://www.nhs.uk/symptoms/chest-pain/"],
];
export function pagesFor(data: LiveData): Section[] {
  const { person: p, trials, notes: n } = data;
  const pages: Section[] = [];
  let group = "01 / Session overview";
  function add(
    title: string,
    lead: string,
    facts: Section["facts"],
    detail: string,
    question: string,
    source?: string,
    graphic?: Section["graphic"],
  ) {
    pages.push({
      group,
      title,
      lead,
      facts,
      detail,
      question,
      source,
      graphic,
    });
  }
  const missing = "Not measured";
  const valid = trials.filter((t) => !t.issue);
  const named = (key: keyof typeof tasks) => valid.find((t) => t.task === key);
  const count = (key: keyof typeof tasks) => {
    const t = named(key);
    return t ? t.hits.length + " in " + t.seconds + " s" : missing;
  };
  const illustrative = n.exampleWalk ? "Illustrative values only. " : "";
  const walk = n.distance && n.duration;
  const speed = walk
    ? (n.distance! / n.duration!).toFixed(2) + " m/s"
    : missing;
  const left = named("left"),
    right = named("right");
  const paired =
    left && right && left.mode === right.mode && left.seconds === right.seconds;
  const knee = named("bend");
  const goalTrials = valid.filter((t) => t.mode !== "CDC chair stand");
  const last = goalTrials[0];
  const absent = "No entry";
  const checks = goalTrials.filter((t) => t.hits.length >= t.target).length;
  const date = trials[0].date.slice(0, 10);
  add(
    "Your movement review",
    p.goal,
    [
      ["Participant", p.label],
      ["Age at assessment", p.age + " years"],
      ["Assessment date", date + " · UTC"],
      ["Assessor", p.operator],
    ],
    valid.length +
      " of " +
      trials.length +
      (trials.length === 1
        ? " attempt could be described. "
        : " attempts could be described. ") +
      (last ? tasks[last.task][0] + " · " + result(last) + ". " : "") +
      (walk
        ? n.exampleWalk
          ? "Walking figures are fictional examples."
          : "A separate timed walk was provided."
        : "Walking speed was not measured.") +
      " Read the results alongside your symptoms and support needs.",
    "What daily task would you most like to make easier? Bring this report to your clinician.",
  );
  add(
    "Who was involved",
    "These details were entered at the start of this session. Check them before sharing a copy.",
    [
      ["Assessor", p.operator],
      ["Professional role", p.profession],
      ["Practice", p.organization || absent],
      ["Registration", p.license || absent],
    ],
    "Consulting professional · " +
      (p.consultant || "No consultant listed") +
      ". An entered title does not verify registration. This personal copy does not carry a clinical signature.",
    "Who is responsible for reviewing these observations and answering questions about your health?",
  );
  add(
    "Your starting point",
    "A movement can look different depending on pain, fatigue, support and the surface underfoot.",
    [
      ["Patient code", p.label],
      ["Your goal", p.goal],
      ["Support and restrictions", p.limits],
      ["Symptoms today", n.symptoms || absent],
    ],
    "Use these details to explain what was different from a typical day. An empty symptom field does not mean there was no pain. Keep medication and health decisions with your care team.",
    "Did you need more help than usual today? What changed before or during the session?",
  );
  add(
    "What was assessed",
    p.plan +
      " was selected after a suitability check." +
      (p.support === "seated"
        ? " Seated tasks only."
        : p.support === "cleared"
          ? " Standing suitability was confirmed by the supervisor."
          : ""),
    [
      ["Timed attempts", String(trials.length)],
      ["Different movements", String(new Set(trials.map((t) => t.task)).size)],
      ["Unscored", String(trials.length - valid.length)],
      [
        "Walking record",
        walk ? "Manual timing supplied" : "No separate timing",
      ],
    ],
    "The next pages show attempts in order. After those, a guide explains what the session can tell you about movement, walking and daily activities. Unmeasured items are questions for review, not failed tests.",
    "Which missing observations would actually change your care? You do not need to perform every test in this guide.",
  );
  add(
    "Reading your comparisons",
    "The reference for ordinary repetitions is the goal set for that attempt. It is not a population average.",
    [
      [
        "Goals reached",
        goalTrials.length
          ? checks + " of " + goalTrials.length
          : "No comparable attempt",
      ],
      ["Latest comparable task", last ? tasks[last.task][0] : missing],
      ["Observed", last ? last.hits.length + " movements" : missing],
      [
        "Agreed reference",
        last ? last.target + " in " + last.seconds + " s" : missing,
      ],
    ],
    last
      ? result(last) +
          ". A difference of one means one movement above or below that specific goal. A higher count is not a reason to increase difficulty."
      : "No valid task with an individual target was available. Standard chair testing requires independent review.",
    "Was the goal realistic for the time, support and symptoms on this occasion?",
    undefined,
    last && (
      <div className="bars">
        {[last.hits.length, last.target].map((value, i) => (
          <div key={i} style={{ display: "contents" }}>
            <b>{i ? "Goal" : "Observed"}</b>
            <span>
              <i
                style={{
                  width:
                    (100 * value) / Math.max(last.hits.length, last.target) +
                    "%",
                  background: i ? "#7660c1" : "#08887f",
                }}
              />
            </span>
            <b>{value}</b>
          </div>
        ))}
      </div>
    ),
  );
  pages.push(...[...trials].reverse().map(trialSection));
  group = "02 / Movement and function";
  add(
    "Knee movement",
    "Knee bends show how the knees moved during the recorded task. They cannot show the condition of cartilage.",
    [
      ["Bends", count("bend")],
      ["Smallest knee angle", knee ? Math.round(knee.range[0]) + "°" : missing],
      ["Largest knee angle", knee ? Math.round(knee.range[1]) + "°" : missing],
      [
        "Observed span",
        knee ? Math.round(knee.range[1] - knee.range[0]) + "°" : missing,
      ],
    ],
    "Smaller angles indicate more bend. The span is the difference between the two extremes during the latest usable attempt. Camera direction and differences between legs can change it. It is not a flexibility target.",
    "Did pain, the need for support or fear of losing balance limit how far you bent?",
  );
  const gaps = last?.hits.slice(1).map((s, i) => s - last.hits[i]) ?? [];
  add(
    "Rhythm and pauses",
    "Timing between completed movements can highlight pauses worth discussing.",
    [
      ["Task", last ? tasks[last.task][0] : missing],
      ["Intervals available", String(gaps.length)],
      [
        "Shortest gap",
        gaps.length ? Math.min(...gaps).toFixed(2) + " s" : missing,
      ],
      [
        "Longest gap",
        gaps.length ? Math.max(...gaps).toFixed(2) + " s" : missing,
      ],
    ],
    gaps.length > 1
      ? "A longer interval could reflect a pause, instructions or a missed movement. A single short trial cannot establish a tendency to fatigue."
      : "At least three movements are needed to compare two gaps. A single interval cannot establish a pattern. Time before the first movement is excluded.",
    "Were pauses planned, or did you notice tiredness, discomfort or uncertainty?",
  );
  add(
    "Standing from a chair",
    "Rising from a chair and bending the knees while standing are different tasks.",
    [
      ["Chair rises observed", count("chair")],
      ["Standard timed window", "30 seconds for the CDC test"],
      ["Independent stopwatch", "Required for a standard result"],
      ["Reference comparison", "See verified clinical assessment only"],
    ],
    "Chair height, using the hands and receiving help change the task. Only a trained reviewer can apply the appropriate reference after an independently timed standard trial. Never convert a short trial into a 30-second result.",
    "Do you use your hands or a higher seat to stand at home? Tell the assessor what feels secure.",
    "[2] CDC chair stand",
  );
  add(
    "Seated movement by side",
    "Lifting a knee while seated is not the same as bearing weight while walking.",
    [
      ["Left", count("left")],
      ["Right", count("right")],
      ["Same time and mode", paired ? "Yes" : "No matched pair"],
      [
        "Count difference",
        paired
          ? Math.abs(left.hits.length - right.hits.length) + " movements"
          : "Withheld",
      ],
    ],
    "The comparison uses the most recent usable attempt on each side. Even if the time matches, differences in support, order or tiredness may explain a gap. The result cannot identify a weaker leg.",
    "Were the chair, back support and instructions the same for both sides?",
  );
  add(
    "Arms and reaching",
    "Raising both arms is one example of a reaching task. It does not measure lifting strength.",
    [
      ["Arm raises", count("arms")],
      ["Target", named("arms") ? String(named("arms")!.target) : missing],
      ["Side-specific strength", missing],
      ["Daily goal", p.goal],
    ],
    "A combined count cannot say which shoulder limits a reach. Overhead motion may be restricted for reasons unrelated to the knees. Ask before trying an unfamiliar range.",
    "Do you notice a difference when dressing, washing your hair or reaching for a light object?",
  );
  add(
    "Posture in context",
    n.posture ||
      "No posture observation was recorded. A knee angle alone does not describe spinal alignment.",
    [
      ["Source", n.posture ? "Assessor observation" : absent],
      ["Support", p.limits],
      ["Symptoms", n.symptoms || absent],
      ["Spinal diagnosis", "Outside this assessment"],
    ],
    "A forward lean can be part of standing up. Viewpoint, chair position and reaching for support all change the appearance. Discuss comfort and function instead of aiming for a single ideal angle.",
    "Which positions feel sustainable? Is changing position difficult without help?",
  );
  group = "03 / Walking and balance";
  add(
    "Walking speed",
    walk
      ? n.exampleWalk
        ? "These fictional figures show how a timed walk would be displayed. They were not measured in the knee test."
        : "A supervisor entered a measured straight walk and an independent time."
      : "No timed walk was entered. Knee bends cannot provide a walking speed.",
    [
      ["Distance", walk ? n.distance + " m" : missing],
      ["Time", walk ? n.duration + " s" : missing],
      ["Average speed", speed],
      ["Walking aid and support", p.limits],
    ],
    "Speed is distance divided by time. One metre per second means covering one metre each second on average. Compare only walks with the same course, start, aid and instructions. There is no pass mark here.",
    "Was this your usual pace? Would the same distance outdoors have required different support?",
  );
  add(
    "Step rhythm",
    illustrative +
      "These averages require a step count over exactly the same distance and time as the walk.",
    [
      ["Steps counted", n.steps ? String(n.steps) : missing],
      [
        "Steps per minute",
        walk && n.steps ? ((60 * n.steps) / n.duration!).toFixed(1) : missing,
      ],
      [
        "Average step length",
        walk && n.steps
          ? ((100 * n.distance!) / n.steps).toFixed(1) + " cm"
          : missing,
      ],
      ["Left versus right", missing],
    ],
    "Steps per minute describes tempo. Average step length divides distance by the number of steps. One stride includes two steps. Short walks and counting errors can strongly affect both estimates.",
    "Were there stops, turns or changes in pace within the measured section?",
  );
  add(
    "Walking observations",
    n.walking ||
      "No walking notes were entered. Tell the assessor about changes that a stopwatch could miss.",
    [
      ["Speed", speed],
      ["Observation source", n.walking ? "Entered by assessor" : absent],
      ["Pain or fatigue", n.symptoms || absent],
      ["Foot clearance", "Requires direct observation"],
    ],
    "Useful observations include a foot catching, a pause before starting or needing a rail. A time or step count alone cannot establish shuffling, limping or a neurological condition.",
    "Have you noticed a new change in walking or an unexpected need for assistance?",
    "[1] CDC mobility assessment",
  );
  add(
    "Turning and transfers",
    "Timed Up and Go includes rising, walking, turning and sitting. It requires a separate supervised assessment.",
    [
      ["Standard course", "3 metres out and back"],
      ["Time in this session", missing],
      ["Turning quality", "See walking notes if recorded"],
      ["Risk classification", "Not provided"],
    ],
    "A straight walk time cannot replace a transfer and turn time. A clinician checks the chair, route, cue, walking aid and independent stopwatch before interpreting a result. Do not estimate it from this session.",
    "Does turning in a narrow space feel different from walking straight ahead?",
    "[1] CDC Timed Up and Go",
  );
  add(
    "Balance and support",
    "A movement count cannot establish your ability to stand steadily without support.",
    [
      ["Static balance", missing],
      ["Falls prediction", "Not provided"],
      ["Usual support", p.limits],
      ["Supervisor", "Required for physical testing"],
    ],
    "The CDC balance assessment uses progressively harder positions with an observer ready to assist. No balance score is assigned here. Do not attempt a challenging stance alone to fill this page.",
    "Have you needed to hold furniture, felt unsteady or experienced a near fall? Tell your clinician when and where.",
    "[3–4] CDC balance and fall prevention",
  );
  group = "04 / Making sense of change";
  add(
    "Assessor observations",
    n.notes ||
      "The assessor did not add a narrative. No conclusion about comfort or movement quality is assumed.",
    [
      ["Recorded by", p.operator],
      ["Session", date],
      ["Symptoms", n.symptoms || absent],
      ["Setting", p.organization || absent],
    ],
    "These notes describe a single visit. Ask the assessor to separate what they saw from what you reported and to clarify anything you do not recognise.",
    "What should be corrected or added before this copy is shared?",
  );
  add(
    "Consistency across attempts",
    "Only repeated measurements of the same task under comparable conditions can support a useful comparison.",
    (() => {
      const pair = last
        ? goalTrials.filter(
            (t) =>
              t.task === last.task &&
              t.mode === last.mode &&
              t.seconds === last.seconds &&
              t.target === last.target,
          )
        : [];
      return [
        ["Matching attempts", String(pair.length)],
        ["Latest count", pair.length ? String(pair[0].hits.length) : missing],
        [
          "Previous in session",
          pair.length > 1 ? String(pair[1].hits.length) : missing,
        ],
        [
          "Difference",
          pair.length > 1
            ? String(pair[0].hits.length - pair[1].hits.length) + " movements"
            : "No comparison",
        ],
      ];
    })(),
    "The difference subtracts the previous count from the latest. Rest, practice and fatigue may change a repeat. This is not a trend across visits or a prediction of future ability.",
    "Were support, symptoms and rest similar enough for this difference to matter?",
  );
  add(
    "What could affect the result?",
    "A missing or interrupted measurement should be discussed before anyone interprets a low number.",
    [
      ["Attempts", String(trials.length)],
      ["Withheld", String(trials.length - valid.length)],
      ["Latest issue", trials.find((t) => t.issue)?.issue || "None recorded"],
      ["Restrictions", p.limits],
    ],
    "Clothing that hides a joint, someone passing in front of the camera or a change of angle can obscure a movement. An unseen movement is not evidence that the person could not perform it.",
    "Which result should be checked by direct observation or an independent measurement?",
  );
  group = "05 / Everyday decisions";
  add(
    "Symptoms and recovery",
    n.symptoms ||
      "No symptom description was supplied. Use this page to prepare for a conversation about recovery.",
    [
      ["Before activity", "Where did you feel discomfort?"],
      ["During activity", "What made you pause?"],
      ["After activity", "Did symptoms settle?"],
      ["Next day", "Did daily tasks change?"],
    ],
    "Describe the location and timing of symptoms rather than relying on a count. Stop a task if it causes concerning pain or instability. Do not push through symptoms to meet a goal.",
    "Does discomfort disrupt sleep, ordinary activity or safe walking? Ask for assessment if it persists or worsens.",
    "[7] NHS joint pain",
  );
  add(
    "Protecting your joints",
    "This assessment cannot estimate wear, cartilage loss or the remaining life of a joint.",
    [
      ["Your activity goal", p.goal],
      ["Limits to respect", p.limits],
      ["What to track", "Comfort and daily function"],
      ["What to avoid", "Chasing a number despite pain"],
    ],
    "Review activities that repeatedly provoke pain with a physiotherapist. Discuss changing duration, load or support one factor at a time. A lower repetition count does not by itself mean you need more training.",
    "Which activity could be adapted so that it fits your present comfort and restrictions?",
    "[5, 7] WHO activity guidance and NHS joint pain",
  );
  add(
    "A safer environment",
    p.age >= 65
      ? "Review recent falls, eyesight, walking aids and medicines with your care team."
      : "Identify places where surfaces, lighting or fatigue change your confidence.",
    [
      ["Walking routes", "Clear loose objects and cords"],
      ["Stairs", "Check lighting and secure rails"],
      ["Footwear", "Discuss secure fit and grip"],
      ["Support", "Keep prescribed aids available"],
    ],
    "Ask for help with hazards you cannot safely address. If dizziness or unsteadiness follows a medication change, contact the prescriber. Do not stop medication on the basis of this report.",
    "Where would extra lighting, a rail or another person’s help make the biggest difference?",
    "[4] CDC fall prevention",
  );
  add(
    "Planning activity",
    "General activity guidance describes populations. It cannot set your personal exercise dose.",
    [
      ["Goal", p.goal],
      ["Starting point", "Current comfortable daily tasks"],
      ["Plan owner", p.consultant || "Confirm with your clinician"],
      ["Review trigger", "New symptoms or loss of function"],
    ],
    "WHO guidance discusses endurance and strength" +
      (p.age >= 65
        ? ", with additional emphasis on balance for older adults"
        : "") +
      ". Ask which activities fit your health and restrictions. A brief session does not prescribe frequency, intensity, weight or repetitions.",
    "Which activities are appropriate now, and what would tell you to pause or seek help?",
    "[5] WHO physical activity",
  );
  add(
    "Food and everyday preferences",
    "No movement score can identify a nutrient deficiency or tell you which diet to follow.",
    [
      ["Foods you enjoy", "List familiar meals"],
      ["Plant foods", "Discuss fruit, vegetables and pulses"],
      ["Protein choices", "Discuss suitable options"],
      ["Restrictions", "Review allergies and medical needs"],
    ],
    "WHO describes a varied diet adapted to culture, availability and individual needs. Bring a typical day of meals to a dietitian. Discuss suitable alternatives to highly salted or sugary foods where relevant.",
    "Which affordable foods fit your preferences, allergies and any plan already prescribed?",
    "[6] WHO healthy diet",
  );
  add(
    "Questions for a dietitian",
    "Use medication, appetite, swallowing and medical history to guide a nutrition review.",
    [
      ["Appetite", "Any unplanned weight change?"],
      ["Meals", "Any chewing or swallowing concerns?"],
      ["Fluids", "Any prescribed limits?"],
      ["Supplements", "Bring a list for review"],
    ],
    "Do not start supplements, change a prescribed diet or increase fluids based on an angle or a count. Ask your clinician about nutrition support if illness or difficulty eating affects your routine.",
    "Would a registered dietitian help adapt meals to your condition, culture or budget?",
    "[6] WHO healthy diet",
  );
  add(
    "When to get help",
    "Stop the activity and seek help if symptoms are concerning. Do not wait for another self-test.",
    [
      ["Emergency", "Persistent sudden chest pain or pressure"],
      [
        "Emergency after injury",
        "Unable to bear weight or a joint out of place",
      ],
      ["Urgent assessment", "A hot swollen joint, especially with fever"],
      ["Arrange a review", "Persistent or worsening joint pain"],
    ],
    "Call local emergency services for an emergency. A previous good result does not make new symptoms safe. If unsure about symptoms, use your local urgent medical service.",
    "Who can help you get medical attention if a new symptom occurs?",
    "[7–8] NHS joint pain and chest pain",
  );
  group = "06 / Follow-up";
  add(
    "Your next conversation",
    n.next ||
      "No next step has been agreed in this record. Arrange a review before changing activity.",
    [
      ["Priority", p.goal],
      ["Assessor", p.operator],
      ["Consultant", p.consultant || "To be confirmed"],
      ["Current limits", p.limits],
    ],
    "The next step above is an entered discussion note. Ask a qualified professional to confirm what is appropriate, who will supervise it and when it should be reviewed.",
    "What will we check next time, and what would cause the plan to change sooner?",
  );
  add(
    "A record for the next visit",
    "Bring a short account of a typical day and a more difficult day. Record what happened without attempting extra tests.",
    [
      ["Date and activity", "____________________"],
      ["Help or equipment", "____________________"],
      ["How it felt", "____________________"],
      ["Recovery afterwards", "____________________"],
    ],
    "For example, note whether you needed the armrests when rising at breakfast, or whether you paused on a familiar route. Record circumstances and symptoms, not a guess about the cause.",
    "Did any everyday task become easier or harder since this session?",
  );
  add(
    "Preparing a fair repeat",
    "Agree on a repeat only when the supervising professional considers it appropriate.",
    [
      ["Movement", last ? tasks[last.task][0] : "Select with assessor"],
      ["Time window", last ? last.seconds + " seconds" : "To agree"],
      ["Support today", p.limits],
      ["Reason to repeat", p.goal],
    ],
    "Keep the chair, camera side, course, instructions and aid consistent when safe. Document a necessary change rather than removing support to make two tests match. Compare similar tasks only.",
    "What is the smallest change you would notice in everyday life?",
  );
  add(
    "Sources and further reading",
    "These links explain the assessment methods and general health information. They do not validate the camera results.",
    [
      ["1–3", "Supervised assessments"],
      ["4", "Fall prevention"],
      ["5–6", "Activity and nutrition"],
      ["7–8", "Symptoms and urgent advice"],
    ],
    "Select a title to read the original guidance. Use local emergency and medical services where you live.",
    "Which guidance applies to your circumstances?",
    undefined,
    <ol>
      {links.map(([name, url]) => (
        <li key={name}>
          <a href={url} target="_blank" rel="noreferrer">
            {name}
          </a>
        </li>
      ))}
    </ol>,
  );
  add(
    "Before you act",
    "This is a self-test report. It describes one session and cannot diagnose a condition, predict injury or establish that exercise is safe.",
    [
      ["Participant", p.label],
      ["Assessment date", date],
      ["Discuss with", p.consultant || "Your physician"],
      ["Personal priority", p.goal],
    ],
    "Keep this copy private. Share it only with people you choose. Bring any earlier comparable reports, relevant medical instructions and questions to your appointment.",
    "Always consult your doctor or the physician responsible for your care to understand these findings and decide what to do next. Do not change treatment, diet or exercise based on this self-test alone.",
  );
  return pages;
}
