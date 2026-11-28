# Nafas

**A low-cost Wi-Fi air sensor connected to an AI service on Huawei Cloud that tells people with asthma whether to Stay, be Careful, or Leave.**

> Entry for the **11th Huawei ICT Competition — Innovation Competition**
> **Topic 1:** Creating Innovative AI Applications Powered by Huawei Cloud
> **Applicable fields:** Daily life and personal health; intelligent home, school, office and clinic.

> **Status:** design stage. The hardware is not built yet, so no results are claimed. Any figure from simulated data will be marked as simulated.

---

## 1. Background and value

About one in ten people in Bahrain has asthma (roughly 92,000 to 172,000 people). In a 2024 study of 340 adults at Bahrain health centres, 42.6% did not have their asthma under control; 77% named perfume or incense as a trigger and about two in three named dust.

The air adds to this: in 2025 Bahrain's fine-dust level (PM2.5) was 7.2 times the World Health Organization (WHO) guideline, 14th highest of 143 countries, and a University of Bahrain study found that burning bakhoor indoors pushed fine dust over the safe limit in every test.

These triggers are invisible. A person with asthma walks into a place with bakhoor, a crowded classroom with the windows shut, or a street before a dust storm, and only finds out when they start coughing. Existing air monitors show numbers such as "PM2.5 = 48", which most people cannot turn into a decision, and none are designed for local triggers like bakhoor and desert dust. Only 37% of primary-care doctors in Bahrain give patients a written asthma action plan (Gulf Daily News, 2022).

### Our solution

Nafas does three things current monitors do not:

1. **Knows the type of pollution:** dust, smoke or mist, smell or gas (perfume, sprays) or a stuffy room (high CO₂).
2. **Gives a clear decision:** Stay, Careful or Leave, with the reason and what to do, in Arabic and English, adjusted to the user's profile (asthma, allergy, COPD, child).
3. **Learns from its users:** when it detects an event, the app asks "What do you see or smell?". Each answer becomes a labelled example that retrains the model.

Nafas uses **Wi-Fi instead of Bluetooth**, so it works in two modes: as a **room monitor** at home, in a classroom or clinic, and **on the go**, clipped to a bag and using the phone's hotspot, with Bluetooth kept as a backup.

Three ways to use it:

- **Room monitor** — plugged in, on home / school Wi-Fi
- **Bedside table** — night mode: dim light, quiet alerts
- **On the go (clipped on a bag)** — phone hotspot; Bluetooth as backup. Always worn outside the bag, never in a pocket.

### Scenarios

- A parent puts Nafas in a child's bedroom and is alerted when bakhoor from the living room reaches it.
- A student gets "Careful: the room is stuffy, open a window" in a crowded class.
- An adult is told to leave a café where people are vaping and to keep the inhaler ready.
- On dust-storm days, older adults and COPD patients are warned before going out.

### Value

Nafas targets one of Bahrain's most common chronic conditions with a device costing about $55–90 in parts, 64–78% less than the leading clip-on monitor (Atmotube PRO 2, $249). It also helps people with allergies, heart or lung disease, older adults, pregnant women and parents of young children. Every user answer builds the first labelled dataset of indoor triggers in Bahraini homes and cafés, data that researchers say Bahrain lacks. Schools, clinics and cafés could later use Nafas room monitors to show they are asthma friendly.

---

## 2. Technologies used

**AI agents and skills:** Huawei Cloud **CodeArts Agent** and the **Huawei Cloud MCP Server / KooCLI** enable an AI agent to provision cloud services from plain-language instructions, including **RDS for MySQL** (reading history, user labels, emergency contacts), **DCS for Redis** (live device status) and **ECS**.

**Huawei Cloud services:**

| Service | Role |
|---|---|
| IoTDA | Device data over MQTT |
| ECS | API, decision engine, alerts, demo page |
| RDS for MySQL | Reading history, user answers (labels), places, profiles, contacts |
| DCS for Redis | Latest reading and alert state per device |
| OBS | Datasets and trained model files |
| ModelArts | Trains and evaluates the pollution-type classifier |
| Message & SMS | Emergency texts with a live link |
| SMN | Backup email alerts |
| Cloud Eye | Alarms if a device stops reporting |

**AI:** a pollution-type classifier (dust, smoke, smell/gas, stuffy room), starting from sensor-physics rules, then a decision-tree model trained on ModelArts and improved with users' "What do you smell?" answers.

**Device and app:** ESP32-C3 (Wi-Fi + Bluetooth LE backup) with PMSA003, SGP41 and SCD40 sensors; React Native app in Arabic and English. Outdoor dust, ozone and NO₂ forecasts come from the Open-Meteo API.

---

## 3. How Huawei Cloud is used at each stage

**Requirement analysis (CodeArts Agent).** We give CodeArts Agent our idea pitch, our supervisor's feedback and the competition rules, and use it to turn them into user stories with testable acceptance criteria, for example: *"When fine particles rise quickly while gas stays steady, classify as smoke and alert within 60 seconds."* Our first design decision came from this kind of review with our supervisor: Wi-Fi with IoTDA instead of Bluetooth, so the device sends data straight to the cloud and works as a room monitor, with Bluetooth kept as a backup. The requirements and coding standards are stored as project knowledge, so the agent keeps the same context for the whole team.

**Provisioning cloud services with AI agents and skills.** We connect our AI agent to the Huawei Cloud MCP server and CLI. Instead of clicking through the console, we describe what we need. The agent proposes the exact settings, a team member approves them, and the agent creates the resources, the security-group rules and the IoTDA product and device model. These prompts are saved as a reusable skill (`nafas-provision`), so the whole environment (ECS, RDS, Redis, OBS bucket, IoTDA) can be rebuilt in minutes rather than hours.

**Code generation (CodeArts Agent IDE).** The agent drafts first versions of the ESP32 firmware (Wi-Fi, MQTT to IoTDA, Bluetooth backup, sensor drivers), the API and decision engine, the RDS table schema, the Redis caching layer and the app screens. We write short specs, let the agent draft the code, then review and edit every change. Because the hardware takes weeks to arrive, the agent also writes a synthetic data generator that imitates each pollution type with realistic noise, so we can build and test the whole pipeline before the sensors arrive. Simulated data is always labelled as simulated.

**Project building.** The code lives in one repository with CodeArts Pipeline: every push runs the unit tests, builds the API container and the firmware, and blocks the merge if a test fails. The ModelArts training job reads the dataset from OBS and writes each new model version back to OBS with its test results, so we always know which model is live.

**Troubleshooting.** We use CodeArts Agent's test generation to create unit tests from recorded sensor sequences, such as a bakhoor session or a stuffy classroom, and its code review to catch bugs before deployment, for example false "smell" alerts while the gas sensor warms up after power-on. Each real bug the agent helps us fix is documented.

**Deployment.** The API, decision engine and web demo page run on ECS behind HTTPS. IoTDA receives the device messages over MQTT with TLS and forwards them to the API; the latest state of each device sits in Redis so the app updates instantly, and the full history and user answers are stored in RDS. Cloud Eye alarms tell us if a device stops reporting. Deployment is one pipeline step, so a fix found in the morning can be live the same day.

**Expected benefit.** The agent should shorten our path from idea to working app and keep the work reproducible: the environment, the data pipeline and the model can all be recreated from the repository and the provisioning skill. We will measure and report the real figures, such as time to the first end-to-end reading and environment rebuild time.

---

## 4. Technical solution

Nafas has three layers: a Wi-Fi sensor device, an AI service on Huawei Cloud, and a mobile app plus web demo page.

```
 Nafas device (ESP32-C3)              Huawei Cloud                                    Users
 ┌──────────────────────┐ MQTT/TLS ┌───────┐   ┌──────────────────────────────┐   ┌─────────────────────┐
 │ PMSA003  dust, smoke │ ───────▶ │ IoTDA │ ─▶│ ECS — Nafas API (Python)     │──▶│ Nafas app (AR / EN) │
 │ SGP41    VOC, NOx    │  Wi-Fi   └───────┘   │ 1. Feature extraction        │   │ Web demo page       │
 │ SCD40    CO₂, temp,  │ (BLE                 │ 2. AI model → type + conf.   │   │ Emergency contacts  │
 │          humidity    │  backup)             │ 3. Decision engine           │   └─────────────────────┘
 │ Status light         │                      │ 4. Alerts: push, SMS, email  │
 │ Button (SOS)         │                      │ 5. Web demo dashboard        │
 └──────────────────────┘                      └───┬──────────┬──────────┬────┘
                                       DCS for Redis   RDS for MySQL   Message & SMS + SMN
                                       (live state)    (history, labels)
                                                           │ labelled data for training
                                  OBS (datasets, models) ◀─┴─▶ ModelArts (training)
```

1. The device reads dust, gas and CO₂ every 2 seconds and sends a summary every 30–60 seconds (at once when the light turns red) over Wi-Fi to **IoTDA** using MQTT with TLS.
2. IoTDA forwards each reading to the Nafas API on **ECS**, which updates the device's live state in **DCS for Redis**.
3. Every 60-second window is turned into features and classified by the model trained on **ModelArts** (stored in **OBS**).
4. The decision engine combines the pollution type, confidence and the user's profile into Stay, Careful or Leave.
5. The app gets the alert, shows the reason, and asks "What do you see or smell?". The answer is saved in **RDS** with the readings and used in the next training run.

### Module 1: Device firmware and Wi-Fi data pipeline

The ESP32-C3 connects to the home, school or phone-hotspot Wi-Fi, reads its sensors every 2 seconds and reports a summary to IoTDA every 30–60 seconds, or at once when the light turns red. If no Wi-Fi is available, it switches to Bluetooth LE and the app forwards the readings to the cloud; if both are down, it applies simple local rules on its light and buffers readings until it reconnects.

```cpp
void loop() {
  if (!mqtt.connected()) reconnect();                // Wi-Fi + MQTT over TLS to IoTDA
  Reading r = readSensors();                         // every 2 s: PMSA003, SGP41, SCD40
  r.pm25 = humidityFix(r.pm25, r.rh);                // SCD40 humidity fixes dust value
  win.add(r);                                        // 60 s window on the device
  setLed(lastDecision, nightMode);                   // green / amber / red, dim at night
  if (buttonLongPress()) sendNow("SOS");             // long-press = SOS
  if (millis() - lastSend > 30000 || win.isRed()) {  // 30–60 s, or now if red
    char msg[256];
    snprintf(msg, sizeof msg,
      "{\"services\":[{\"service_id\":\"Air\",\"properties\":"
      "{\"pm25\":%d,\"pm10\":%d,\"pm25_rise\":%d,"
      "\"voc\":%d,\"voc_rise\":%d,\"nox\":%d,\"co2\":%d}}]}",
      win.pm25(), win.pm10(), win.pm25Rise(),
      r.voc, win.vocRise(), r.nox, r.co2);
    mqtt.publish(reportTopic.c_str(), msg);          // .../sys/properties/report
    lastSend = millis();
  }
  delay(2000);
}
```

### Module 2: Pollution-type classifier

Each pollution type has a physical signature, so we turn a 60-second window into a few meaningful features. Simple rules make Nafas useful from day one; the ModelArts model then learns the boundaries from our labelled tests and user answers. The thresholds below are starting values that we tune on our own tests.

```python
def features(s):                                      # one summary = last 60 s on device
    return {
        "pm25":       s["pm25"],
        "pm25_rise":  s["pm25_rise"],                 # how fast particles appear
        "fine_ratio": s["pm25"] / max(s["pm10"], 1),  # smoke fine, dust coarse
        "voc_rise":   s["voc_rise"],                  # SGP41 VOC index (smells)
        "nox":        s["nox"],                       # SGP41 NOx: stove, traffic
        "co2":        s["co2"] }

def rule_baseline(f):                                 # day-one rules, before the model
    if f["co2"] > 1000:                                 return "stuffy"
    if f["pm25_rise"] > 25 and f["fine_ratio"] > 0.7:  return "smoke"
    if f["voc_rise"] > 100 and f["pm25_rise"] < 5:     return "smell"
    if f["nox"] > 20 and f["pm25_rise"] < 5:           return "smell"
    if f["pm25"] > 35 and f["fine_ratio"] < 0.5:       return "dust"
    return "clean"

# ModelArts training job: data from OBS, unseen tests kept aside
model = DecisionTreeClassifier(max_depth=6, class_weight="balanced")
model.fit(X_train, y_train)
print(classification_report(y_test, model.predict(X_test)))
```

### Module 3: Decision engine and human-in-the-loop feedback

The engine turns the type, the model's confidence and the user's sensitivity into one decision, writes the live state to Redis and the event to RDS, and asks the user to confirm what they notice. If the air is serious and the user does not tap "I'm OK", or presses SOS, emergency contacts get an SMS with a live link (Message & SMS) and a backup email (SMN).

```python
RISK = {"clean": 0, "stuffy": 1, "smell": 1, "dust": 2, "smoke": 2}

def decide(dev, ptype, conf, f, profile):
    risk = RISK[ptype]
    if profile.sensitive and f["pm25"] > 35: risk = 2   # asthma, COPD, child
    if conf < 0.6: risk = min(risk, 1)                  # unsure: be careful and ask
    decision = ["Stay", "Careful", "Leave"][risk]
    redis.hset(f"dev:{dev}", mapping={"decision": decision, "type": ptype})
    db.execute("INSERT INTO events (device_id, type, conf, decision, ts) "
               "VALUES (%s, %s, %s, %s, NOW())", (dev, ptype, conf, decision))
    if risk > 0: push.ask(dev, "What do you see or smell?")
    if risk == 2: escalate(dev)                         # level 1 = light on the device
    return decision

def escalate(dev):
    push.send(dev, "Leave now", loud=True)              # level 2: Huawei Push Kit
    if not wait_for_ok(dev, minutes=2):                 # level 3: no "I'm OK" tap
        notify_contacts(dev)

def notify_contacts(dev):                               # also used by the SOS button
    for c in db.contacts(dev, opted_in=True):           # replied YES by SMS
        sms.send(c.phone, live_link(dev))               # Message & SMS + live link
        smn.publish(c.email, live_link(dev))            # SMN: backup email
    push.send(dev, "Call 999", button="tel:999")        # one tap, never automatic
```

---

## 5. Results and measurable metrics

Nafas is at the design stage and the hardware is not built yet, so no results are claimed here. The table shows how each result will be measured. Real tests (bakhoor, vape, perfume, cooking, stuffy room, dust and clean air; 5 × 30 minutes each, about 27,000 readings) will be recorded before the national round, and any figure from simulated data will be marked as simulated.

| Metric | How we will measure it | Target |
|---|---|---|
| Pollution-type accuracy (5 classes) | One recorded test of each type kept aside, never used in training | ≥ 85% |
| Time from event to alert | Time the event starts vs time the alert reaches the app | ≤ 60 s (device reads every 2 s) |
| Cloud processing per reading | API timing logs on ECS | < 500 ms |
| Device cost | Parts list for the prototype | $55–90: 64–78% below Atmotube PRO 2 ($249) |
| Environment rebuild with AI agent | Time to recreate ECS, RDS, Redis, OBS and IoTDA with the skill vs by hand | Minutes instead of hours |
| Labelled dataset | Recorded and labelled tests stored in RDS / OBS | ≈ 27,000 real labelled readings |

---

## Team

**University:** Bahrain Polytechnic  
**Team name:** Nafas

| Role | Name |
|---|---|
| Instructor | Dr. Abdelhameed Fawzy |
| Student (team leader) | Hajar Khaled Aljafen |
| Student | Rawan Yusuf Mahmood |
| Student | Mariam Sayed Haider Hashem |

**Team leader email:** Hajaraljafen29@gmail.com
