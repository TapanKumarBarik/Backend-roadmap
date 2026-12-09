# Dare to Dream: How This Program Works

<!-- hero: program -->
**Track 01: Introduction · Lecture 1 of 182 · Day 1** · Prerequisites: none

> [!sixty]
> 1. **182 lectures, 14 tracks, taken in order.** Each track uses the tools of the ones before it, and every lecture comes with the problems of its day, listed on the problem map.
> 2. **Try first, hint second, solution last.** Stuck for 30 to 45 minutes? Read one hint. Still stuck? Read the solution, close it, and write it again from memory.
> 3. **Come back on a schedule.** A problem you solved returns after 1, 3, 7, 14 and 30 days. Testing yourself and spacing it out beat rereading, in the studies the lecture cites.
> 4. **An interview loop has a shape.** An online assessment, a phone screen, then several one-to-one rounds: coding, system design, object-oriented design and behavioural. Ask the recruiter which ones you get.
> 5. **Prepare the round most people skip.** Write five or six true stories from your own work in STAR form (Situation, Task, Actions, Result), about two minutes each.

## Roadmap

This is the first lecture of the SDE Program: 14 tracks and 182 lectures that take you from your first loop over an array to designing systems for millions of users. Before any code, this lecture answers three questions: how the program is laid out, how to study it so that it sticks, and what the interviews you are preparing for actually look like.

After this lecture you will be able to:

- find any lecture and its problems on the [problem map](/practice/problem-map/), and know what a lecture gives you
- plan your weeks by lectures, and schedule reviews of what you solve
- name the stages of a software engineering interview and say which track prepares you for each round

> [!key] A plan you follow beats a plan you admire. The program turns one big goal into 182 small lectures, each with the problems of its day. Your job is not to go fast: it is to show up, solve the problems yourself, and come back to them until they are easy.

## How the program is organised

### Tracks, lectures and days

The 182 lectures sit in 14 tracks, and the tracks fall into nine groups. They are built to be taken in order: each one uses the tools of the ones before it.

```mermaid
flowchart TD
  A["Start here<br>Introduction: 3 lectures"] --> B["Problem solving foundations<br>2 tracks, 27 lectures"]
  B --> C["Advanced DSA<br>4 tracks, 53 lectures"]
  C --> D["CS fundamentals<br>databases, OS, networks: 24 lectures"]
  D --> E["Low-level design<br>2 tracks, 21 lectures"]
  E --> F["High-level design<br>18 lectures"]
  F --> G["Data engineering<br>24 lectures"]
  G --> H["Beyond code<br>product management, competitive programming: 12 lectures"]
```

| Track | Lectures | Numbers |
|---|---:|---|
| [01 Introduction](../README.md) | 3 | 1 to 3 |
| [02 Problem Solving Foundations 1](../../02-problem-solving-foundations-1/README.md) | 13 | 4 to 16 |
| [03 Problem Solving Foundations 2](../../03-problem-solving-foundations-2/README.md) | 14 | 17 to 30 |
| [04 Advanced DSA 1](../../04-advanced-dsa-1/README.md) | 14 | 31 to 44 |
| [05 Advanced DSA 2](../../05-advanced-dsa-2/README.md) | 15 | 45 to 59 |
| [06 Advanced DSA 3](../../06-advanced-dsa-3/README.md) | 13 | 60 to 72 |
| [07 Advanced DSA 4](../../07-advanced-dsa-4/README.md) | 11 | 73 to 83 |
| [08 CS Fundamentals](../../08-cs-fundamentals/README.md) | 24 | 84 to 107 |
| [09 LLD: Object-Oriented Design and Analysis](../../09-lld-object-oriented-design/README.md) | 12 | 108 to 119 |
| [10 LLD: Practical Software Engineering and Design](../../10-lld-practical-design/README.md) | 9 | 120 to 128 |
| [11 High-Level Design](../../11-high-level-design/README.md) | 18 | 129 to 146 |
| [12 Data Engineering](../../12-data-engineering/README.md) | 24 | 147 to 170 |
| [13 Product Management for Software Engineers](../../13-product-management/README.md) | 1 | 171 |
| [14 DSA for Competitive Programming](../../14-dsa-for-competitive-programming/README.md) | 11 | 172 to 182 |

Each lecture also carries a **day**: the day of the schedule the program was built on that set its problems. Day numbers run from 1 to 218, a few tracks overlap, and not every number has a lecture. Plan by lectures, not by days.

### What one lecture gives you

- **Notes**, like this page: the idea, the explanation, code you can run in the page, diagrams, exercises, a quiz and a glossary.
- **The problems of its day.** Open a lecture on the [problem map](/practice/problem-map/) to see them in order. There are 760 in all: 553 coding problems, 206 quiz questions and one design exercise (it comes tomorrow). A coding problem that is on the site opens in the Practice Center, where you write a function and run it against tests in the page.
- **Problems that come back.** 58 times, a problem set on an earlier day is set again on a later one. That is deliberate: see "How to study" below.

The notes are being written lecture by lecture, and the map marks the ones still to come. The problems of every lecture are already listed, so you can practise ahead of the notes.

> [!pitfall] Collecting is not learning. Bookmarking every problem list you find feels productive and teaches nothing. One list, worked in order, with every problem solved by you, beats five lists skimmed.

## How to study

### The daily loop

```mermaid
flowchart LR
  A["Read the lecture"] --> B["Solve the day's problems yourself"]
  B -->|"stuck for 30 to 45 minutes"| C["Read one hint, then try again"]
  C -->|"still stuck"| D["Read the solution, close it,<br>write it again from memory"]
  B --> E["Review queue:<br>back after 1, 3, 7, 14, 30 days"]
  D --> E
  E --> F["Every few weeks:<br>a timed mock interview"]
```

The 30 to 45 minutes is a rule of thumb, not a law: long enough that you really try, short enough that one problem does not eat your evening. What matters is the order. You try first, a hint second, and the solution last, and a problem you needed the solution for is one you write again, from memory, a day later.

### Why this works: testing yourself, and spacing it out

This is not a matter of taste. Memory research has tested these habits for decades:

- In a review of ten common study techniques, Dunlosky and colleagues (2013) rated **practice testing** (making yourself recall the answer) and **distributed practice** (spreading study out over time) as the two of high usefulness. Rereading and highlighting came out low.
- Roediger and Karpicke (2006) had students either reread a passage or recall it. Rereading did slightly better five minutes later; recalling did clearly better two days and a week later.
- Cepeda and colleagues (2006) pooled hundreds of experiments on spacing: the same study time, spread out, is remembered longer than when it is crammed, and the longer you need to remember something, the longer the gaps can be.

For this program that means: **solving beats reading solutions, coming back on a schedule beats cramming, and mixing topics in review beats doing twenty of the same kind in a row** (mixing, or "interleaving", was rated moderately useful in the same review: it teaches you to recognise which method a problem needs). The returning problems on the map and the review queue in the Practice Center exist for exactly this.

> [!model] A solution you have read is a path you have seen. A solution you have written from memory, twice, a week apart, is a path you have walked. Only the walked one is there in an interview.

> [!pitfall] Reading a solution and nodding feels like progress, because the explanation is easy to follow. The test is whether you can write it tomorrow with the page closed. If you cannot, you have not learned it yet: put it in the review queue.

### Plan your pace and your reviews

Run this to see how long the program takes at a few paces, and when a problem you solve today comes back. Change the numbers to your own.

````carousel

```python
from datetime import date, timedelta

LECTURES = 182                 # the lectures in the program
REVIEW_AFTER = [1, 3, 7, 14, 30]  # days, the gaps the Practice Center's review queue uses

# 1. How long the program takes at your pace
for per_week in (3, 5, 6):
    weeks = -(-LECTURES // per_week)  # round up
    print(f"{per_week} lectures a week: {weeks} weeks (about {weeks * 7 / 30.4:.0f} months)")

# 2. When a problem you solve today comes back for review
solved = date(2027, 1, 4)
print()
print(f"solved on {solved:%a %d %b}")
for gap in REVIEW_AFTER:
    days = "day " if gap == 1 else "days"
    print(f"  review after {gap:>2} {days}: {solved + timedelta(days=gap):%a %d %b}")
```

```text
3 lectures a week: 61 weeks (about 14 months)
5 lectures a week: 37 weeks (about 9 months)
6 lectures a week: 31 weeks (about 7 months)

solved on Mon 04 Jan
  review after  1 day : Tue 05 Jan
  review after  3 days: Thu 07 Jan
  review after  7 days: Mon 11 Jan
  review after 14 days: Mon 18 Jan
  review after 30 days: Wed 03 Feb
```

<!-- slide -->

```javascript
const LECTURES = 182;                   // the lectures in the program
const REVIEW_AFTER = [1, 3, 7, 14, 30]; // days, the gaps the Practice Center's review queue uses

// 1. How long the program takes at your pace
for (const perWeek of [3, 5, 6]) {
  const weeks = Math.ceil(LECTURES / perWeek);
  console.log(`${perWeek} lectures a week: ${weeks} weeks (about ${Math.round((weeks * 7) / 30.4)} months)`);
}

// 2. When a problem you solve today comes back for review
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const show = (d) => `${DAYS[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]}`;

const solved = new Date(Date.UTC(2027, 0, 4)); // months count from 0, so 0 is January
console.log();
console.log(`solved on ${show(solved)}`);
for (const gap of REVIEW_AFTER) {
  const due = new Date(solved);
  due.setUTCDate(due.getUTCDate() + gap);
  const days = gap === 1 ? 'day ' : 'days';
  console.log(`  review after ${String(gap).padStart(2)} ${days}: ${show(due)}`);
}
```

```text
3 lectures a week: 61 weeks (about 14 months)
5 lectures a week: 37 weeks (about 9 months)
6 lectures a week: 31 weeks (about 7 months)

solved on Mon 04 Jan
  review after  1 day : Tue 05 Jan
  review after  3 days: Thu 07 Jan
  review after  7 days: Mon 11 Jan
  review after 14 days: Mon 18 Jan
  review after 30 days: Wed 03 Feb
```

````

Five lectures a week is about nine months, and that is before reviews and mock interviews. Pick a pace you can keep in a bad week, not one you can keep in a good one.

### The tools that do the bookkeeping

You do not need a spreadsheet: the site keeps track for you.

| Tool | What it does for you |
|---|---|
| [Problem map](/practice/problem-map/) | Every lecture as a block, in order; open one for its problems, filter by topic, difficulty or what is on the site |
| [Practice Center](/practice/) | Coding problems you solve in the page against tests, quizzes and interview question sets |
| [Find your level](/practice/level/) | A five-minute test that says where to start |
| [Review](/practice/review/) | The problems you solved and the questions you missed, back after 1, 3, 7, 14 and 30 days |
| [Today's drill](/practice/drill/) | Five quick questions from across the quizzes, new every day |
| [Mock interview](/practice/mock/) | A timed interview for a track: no hints, a scorecard at the end |
| [Design mock interview](/practice/design-mock/) | 45-minute low-level and system design prompts with a diagram board and a rubric |
| [Prep tracker](/tracker/) | A checklist of interview topics with confidence grades and revision reminders |

Your progress is kept in your browser; sign in with Google to keep it across devices.

## What a software engineering interview loop looks like

Companies differ, but most large ones use the same shape. Amazon, for example, describes its process as assessments, a phone screen and an "interview loop", in which you meet current employees one at a time and "each person will assess different aspects of your skills and experience". Meta calls the final stage its "full loop".

```mermaid
flowchart TD
  A["Apply"] --> B["Online assessment<br>a timed coding test"]
  B --> C["Phone screen<br>coding, or a talk about your work"]
  C --> D["Interview loop: several one-to-one rounds<br>coding: data structures and algorithms<br>system design<br>object-oriented design<br>behavioural: your past work"]
  D --> E["Decision"]
```

Which rounds you get depends on the company, the level and the country. Entry-level loops lean on coding; design rounds carry more weight as the role gets more senior (Amazon keeps separate preparation pages for its SDE II and SDE III roles). The reliable way to know is to ask your recruiter, which is also what Amazon's own preparation page tells candidates to do first.

Amazon publishes the technical topics its software engineering interviews draw on. Here they are next to the part of this program that prepares you for each:

| Topic on Amazon's list | Where this program covers it |
|---|---|
| Programming language, data structures, algorithms, coding | Tracks 02 to 07 and 14: every coding problem, solved in the page |
| Object-oriented design | Tracks 09 and 10, and [lecture 3](../03-low-level-design-the-basics/README.md) of this track |
| Databases, operating systems, internet topics | Track 08 |
| Distributed computing | Track 11, and [lecture 2](../02-high-level-design-the-basics/README.md) of this track |
| General machine learning and artificial intelligence | Not this program: the site's [Machine Learning](../../../ml/README.md) and [GenAI](../../../genai/README.md) areas |

The same page says what interviewers look for: not whether you memorised every detail, but "your ability to apply what you know to solve problems efficiently and effectively". That is why this program is built around solving, not reading.

The behavioural round is the one most engineers prepare least for. Its questions ask for real examples from your past ("Tell me about a time you took a risk, made a mistake, or failed" is one of Amazon's), and Amazon's interview-loop page offers the **STAR** method as one way to structure an answer: the **S**ituation, the **T**ask you had, the **A**ctions you took and the **R**esult. Prepare five or six true stories from your own work or projects, each told in about two minutes, and you can answer most behavioural questions with one of them.

## Practice

### 1. Find your starting point

Take [Find your level](/practice/level/). Write down where it says to start, and which areas came out weakest.

<details>
<summary>How to use the result</summary>

If you are new to problem solving, start at lecture 4 (Problem Solving Foundations 1) and take every lecture in order. If the coding part came out strong, still take the foundations tracks, but faster: solve the problems first and read the notes only for the ones you could not do. Do not skip the review queue at any level.

</details>

### 2. Make your week

Pick the days and the time of day you will study, and how many lectures a week that gives you. Run the planning program above with your number.

<details>
<summary>An example week</summary>

Five lecture evenings (Monday to Friday, 75 minutes each: 20 minutes of notes, the rest on problems), Saturday for the review queue and anything left over, Sunday off. That is 5 lectures a week, about nine months for the program. A plan with a day off survives a bad week; a plan with none does not.

</details>

### 3. Read the map

Open the [problem map](/practice/problem-map/). Open lecture 4, then set the Status filter to "On the site" and the Difficulty to "Easy". Solve one of the problems that are left.

<details>
<summary>What to notice</summary>

Each block shows the lecture's day, how many problems it sets and how hard they are; a lecture's own view lists its problems in the order the day set them. The filters work across the whole program, so "On the site" plus a difficulty is a quick way to find something to practise between lectures.

</details>

### 4. Map one loop

Pick a company you want to work for. Find its careers page about interviewing, and write down its stages and the rounds of its final loop.

<details>
<summary>An example, from Amazon's own pages</summary>

Online assessment (it includes a coding test), phone screen, then the interview loop: several one-to-one interviews, each assessing different skills. The technical topics listed are programming language, data structures, algorithms, coding, object-oriented design, databases, distributed computing, operating systems, internet topics and general machine learning and AI. The behavioural questions ask for real examples from your past, and the page offers the STAR method as one way to structure them (not the only one).

</details>

### 5. Write one STAR story

Pick a time you were stuck on something hard: a bug, a project, an exam. Write it in four short parts: situation, task, action, result.

<details>
<summary>A good shape</summary>

**Situation** (one or two sentences: where, when). **Task** (what you had to do, and why it was hard). **Action** (most of the story: what *you* did, step by step, with "I", not "we"). **Result** (what happened, with a number if there is one, and what you would do differently). About two minutes when said aloud.

</details>

> [!check]
> - I can name the nine groups of the program in order
> - I know where to find a lecture's problems and how to filter them
> - I can explain why solving and spaced review beat rereading
> - I can name the stages of an interview loop and the track that prepares each round

## Project: your first 12 weeks

Make your plan for the next 12 weeks and keep it where you will see it every day.

1. Run the planning program with your pace. Write down which lectures you will reach by week 4, week 8 and week 12.
2. Put your study slots in your calendar, with one free day a week.
3. Book three [mock interviews](/practice/mock/) with yourself: at the end of weeks 4, 8 and 12, on the tracks you have finished.
4. Keep a one-line log per study day: the lecture, the problems solved, the ones you needed a hint for.
5. At the end of week 4, compare the log with the plan and change the pace if you have to. Changing the plan is fine; dropping it is not.

## Interview questions

> [!interview] "Tell me about yourself."
> A strong answer takes 60 to 90 seconds and has a direction: what you do now, the one or two things before it that matter for this role, and why this role is the next step. It is not your CV read aloud. Practise it until it sounds like you, not like a script.

> [!interview] "Tell me about a time you were stuck on a hard problem. What did you do?"
> Use STAR. The interviewer is listening for your actions: how you narrowed the problem down, who you asked and when, what you tried. Give a concrete result, and say what you learned. A story where you asked for help at the right time is a good story.

## Quiz

1. You solved a problem today by reading its solution. What should happen next?
   - A) Move on: you have seen how it works
   - B) Write it again from memory tomorrow, and let the review queue bring it back
   - C) Read three more solutions of the same kind
   - D) Bookmark it for the week before your interview
2. In Dunlosky and colleagues' 2013 review, which two techniques were rated most useful?
   - A) Rereading and highlighting
   - B) Summarising and rereading
   - C) Practice testing and distributed practice
   - D) Highlighting and making flashcards of every page
3. Why does the program set some problems again on a later day?
   - A) By mistake
   - B) Spaced practice: recalling something after a gap makes it last longer
   - C) To make the lists look longer
   - D) Because the later lecture has no problems of its own
4. Which stage usually comes first in a large company's hiring process?
   - A) The behavioural round
   - B) The system design round
   - C) An online assessment or a phone screen
   - D) The offer discussion
5. Which tracks prepare you for an object-oriented design round?
   - A) Tracks 02 and 03
   - B) Tracks 09 and 10
   - C) Track 12
   - D) Track 14
6. What does the R in STAR stand for, and what should it contain?
   - A) Reason: why the task was given to you
   - B) Result: what happened, ideally with a number, and what you learned
   - C) Role: your job title at the time
   - D) Risk: what could have gone wrong

<details>
<summary>Show Answer Key</summary>

1. **B**: a problem you needed the solution for is one you have not learned yet. Writing it from memory a day later, then again in review, is what makes it yours.
2. **C**: practice testing and distributed practice were the two techniques rated high; rereading and highlighting were rated low.
3. **B**: recalling after a gap is what makes it last; the review queue does the same for the problems you choose.
4. **C**: most processes start with an online assessment, a phone screen or both, before the loop.
5. **B**: tracks 09 and 10 are low-level (object-oriented) design; lecture 3 of this track is the first look.
6. **B**: the result, ideally measurable, and what you learned or would do differently.

</details>

## Glossary

- **Lecture:** one numbered unit of the program (1 to 182): its notes and the problems of its day.
- **Track:** a group of lectures on one subject, taken in order; the program has 14.
- **Day:** the day of the program's schedule that set a lecture's problems; plan by lectures, not days.
- **Problem map:** the page that shows every lecture as a block and lists its problems in order.
- **Practice testing:** making yourself recall or solve, instead of rereading; one of the two most useful study techniques.
- **Distributed practice:** spreading study of the same material over time, with gaps, instead of cramming.
- **Interleaving:** mixing different kinds of problems in one session, so you learn to recognise which method each needs.
- **Review queue:** the Practice Center's list of problems you solved or missed, brought back after 1, 3, 7, 14 and 30 days.
- **Online assessment:** a timed coding test taken online, often the first technical step of hiring.
- **Interview loop:** the final set of one-to-one interviews, each assessing a different skill.
- **STAR:** a way to tell a behavioural story: situation, task, action, result.

## Practice problems for this lecture

This lecture sets no problems. The first one is tomorrow's design exercise in [lecture 2](../02-high-level-design-the-basics/README.md), and the first coding problems come with lecture 4, Introduction to Problem Solving. Every lecture's problems are on the [problem map](/practice/problem-map/#lecture-1).

## Further reading & sources

- [Interviewing at Amazon](https://www.amazon.jobs/content/en/how-we-hire/interviewing-at-amazon) - Amazon's own description of its hiring stages: assessments, phone screening and the interview loop.
- [Interview loop](https://www.amazon.jobs/content/en/how-we-hire/interview-loop) - Amazon on how the loop works (one-to-one interviews, each assessing different skills), example behavioural questions, and the STAR method.
- [Software development interview topics](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/software-development-topics) - the technical topics Amazon lists for SDE interviews, and what interviewers look for; the source of the table above.
- [Preparing for Your Full Loop Interview at Meta](https://www.metacareers.com/swe-prep-onsite) - Meta's preparation page and guide for its final round of software engineering interviews.
- [Improving Students' Learning With Effective Learning Techniques](https://doi.org/10.1177/1529100612453266) - Dunlosky, Rawson, Marsh, Nathan and Willingham (2013), the review that rated ten study techniques; practice testing and distributed practice came out on top.
- [Test-Enhanced Learning](https://doi.org/10.1111/j.1467-9280.2006.01693.x) - Roediger and Karpicke (2006): recalling a passage beat rereading it when tested days later.
- [Distributed practice in verbal recall tasks: A review and quantitative synthesis](https://doi.org/10.1037/0033-2909.132.3.354) - Cepeda, Pashler, Vul, Wixted and Rohrer (2006), the large review of spacing experiments.
- [Tech Interview Handbook](https://www.techinterviewhandbook.org/) - a free, widely used guide to the interview process, from the resume to the behavioural round.

## Next

Next: [High-Level Design: The Basics](../02-high-level-design-the-basics/README.md) · Track overview: [Track: Introduction](../README.md)
