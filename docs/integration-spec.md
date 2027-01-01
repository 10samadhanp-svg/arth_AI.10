# ARTHAI: EXISTING PROJECT FEATURE INTEGRATION
## Master Implementation Instructions

> **Note for the coding agent:** The current repository is the application to modify. Where this file mentions the original ZIP, use the current repository, which contains newer work. Follow the stage prompt you are given: if it says audit only, change no code.

You are working on an existing application, not creating a new website.

Three source files were provided:

1. `arth_AI.10-main.zip`: the original application. It is the project you must modify.
2. `ARTHAI_PROJECT_CONTEXT.md`: technical context, existing architecture and feature specifications.
3. `basic idea of web site.pdf`: the detailed product vision, intended user experience, interactions and functional requirements.

Your task is to integrate the required functionality from the two reference documents into the original project.

Do not create a replacement application. Do not rebuild the project from scratch. Do not replace its existing visual identity.

---

## 1. Non-negotiable rule: preserve the original visual identity

The original application is the visual source of truth. Preserve its existing:

- Colour palette and design tokens
- Typography
- Backgrounds and surfaces
- Navigation and page structure
- Component styling
- Spacing, proportions and visual hierarchy
- Existing animations and visual treatments
- Overall appearance and identity

The PDF and MD are functional and product-requirement references. Their separate proposed visual identity must not be imported into the original application.

Do not introduce:

- Bitmap or dot-matrix objects
- ASCII typography or floating ASCII characters
- A new colour palette
- A new design system
- A replacement dashboard
- A new navigation structure
- An unrelated visual redesign

Do not reinterpret this task as an opportunity to make the application look like another version of ArthAI.

New features must use the original application's existing design language. Where a new component is necessary, style it consistently with the components already present. Before making changes, inspect the actual application, identify its existing visual patterns and reuse them.

---

## 2. First: audit the existing project

Before implementation, inspect the complete project. Pay particular attention to the existing:

- Document upload and processing workflow
- Document Studio and document viewer
- AI Tutor and its conversation functionality
- Audio generation API and audio player
- Interactive Diagram Explorer and spatial diagram functionality
- Diagram analysis and component-selection APIs
- Quiz generation and submission workflow
- Learning progress and revision tracking
- Personal Learning Library and Quick Notes
- Database schema, Supabase integration, authentication and ownership policies

Do not assume that an existing feature is complete merely because a route, component or API exists. For each relevant feature, determine:

1. What already works
2. What is partially implemented
3. What is missing
4. What needs to be extended
5. What existing functionality must remain untouched

Do not create duplicate routes, components, APIs, database tables or service layers when existing ones can be extended.

Preserve the existing Next.js, React, TypeScript, Tailwind CSS and Supabase architecture. Do not replace the stack or database.

After the audit, proceed with implementation. Do not spend the entire task producing a report instead of making the requested changes.

---

## 3. Priority one: complete audio-first learning experience

This is the most important feature in this integration. The existing audio functionality must be developed into the complete synchronized audio teaching experience described in both reference documents.

Audio is not simply a text-to-speech button. It is not an ordinary media player. It is the voice of the teaching environment.

The AI's spoken explanation, written explanation, transcript, document reference, teaching-board content, spatial diagram and relevant visual highlights must operate as one connected experience.

### 3.1 Audio must work with uploaded documents

When a student uploads a PDF or supported educational document:

1. Process and understand the actual uploaded material.
2. Preserve the original document and its page structure.
3. Generate a source-grounded teaching explanation.
4. Make that explanation available as written teaching content.
5. Make the same explanation available for spoken narration.
6. Synchronize the narration with the written explanation and relevant document content.

The audio must explain the material being taught, not read an unrelated generic summary. The student must be able to listen while following the original document and the AI-generated teaching notes. Do not require students to navigate to a separate audio page to listen to their lesson.

### 3.2 The complete floating audio dock

Use the original application's visual identity. The intended arrangement:

- A floating audio interface near the bottom centre of the learning environment
- The current spoken sentence displayed above the waveform
- A dotted waveform that changes height with the speech
- A moving playback-position indicator
- A soft visual distinction between played and unplayed portions
- A transcript that can expand and collapse
- Playback controls integrated into the same interface

Avoid turning every part into a separate bordered card or adding harsh dividing lines. When audio is inactive, the dock should be compact and unobtrusive. When narration begins, it should expand naturally.

#### Required controls

- Play
- Pause
- Rewind 10 seconds
- Forward 10 seconds
- Playback speed selection
- Microphone activation
- Bookmarking
- Transcript expansion and collapse
- Interrupt narration
- Resume narration
- Seeking through the audio
- Sentence-level seeking where technically supported

Controls must perform their actual functions. Do not create decorative buttons.

### 3.3 Real narration and transcript synchronization

This requirement is critical. The displayed and highlighted text must correspond to the actual position of the audio.

Implement a shared, event-driven synchronization mechanism rather than separate timers and unrelated visual effects. The system should connect:

- Audio playback position
- Audio duration
- Playback rate
- Current narration segment
- Current sentence or phrase
- Transcript position
- Active text highlight
- Teaching-board content
- Original document page or passage
- Relevant spatial diagram component
- Relevant visual focus state

Use real timing and alignment metadata from the speech provider wherever available.

The MD describes speech generation with word-boundary timing metadata. Inspect the project's speech provider and existing implementation before deciding how to integrate this. Do not assume that every TTS provider automatically supplies reliable word-level timing.

If the current provider does not supply suitable timing, implement a clearly defined alignment approach and accurately handle estimated timing. Do not represent estimated alignment as exact provider-generated word timing.

The waveform, transcript and highlighting must follow the actual playback timeline. They must not merely animate independently while audio happens to be playing.

#### Synchronization behaviour

When narration progresses:

- Display the matching text.
- Highlight the currently spoken sentence or phrase.
- Update the transcript position.
- Bring the corresponding original document passage into focus where possible.
- Reveal or focus the relevant teaching-board content.
- Highlight the corresponding spatial diagram component when applicable.

When the student pauses:

- Stop the narration highlight at the corresponding position.
- Preserve the current learning position.

When the student resumes:

- Continue from the correct position.
- Restore the appropriate visual state.

When the student seeks backwards or forwards:

- Update the transcript, sentence highlight and visual context to match the new position.

When the student interrupts:

- Stop the current narration.
- Preserve the relevant learning context.
- Allow the student to ask a follow-up question.

When the AI responds to that question:

- Generate a contextually appropriate response.
- Update the written explanation.
- Generate the corresponding narration.
- Synchronize the new narration with its written and visual content.

Do not lose the student's previous learning position during interruptions or follow-up questions.

### 3.4 Microphone and spoken interaction

The microphone must be accessible during the learning experience. Students should be able to interrupt narration and speak naturally. Support:

- Explicit microphone permission
- Visible listening, processing, inactive and unavailable states
- Speech-to-text where a real integration is available
- Asking contextual questions about the current lesson
- Requesting simpler explanations
- Asking for additional examples
- Changing the explanation language
- Resuming the lesson

Never record silently. The student must control when the microphone is listening and be able to stop it. Account for browser autoplay restrictions and permission-denied cases. Do not claim speech recognition works for a language until it has been connected and tested.

### 3.5 Independent language settings

Preserve the distinction between:

1. Website interface language
2. Written explanation language
3. Spoken audio language
4. Explanation difficulty: simple, intermediate or advanced

Changing the spoken language must not automatically change the interface language. Changing the written explanation language must not require uploading the document again. Prioritise English, Hindi and Marathi as specified in the project documents. Clearly identify unavailable language capabilities.

### 3.6 Audio bookmarking and persistence

Allow students to bookmark relevant audio positions. Where appropriate, preserve:

- Document and workspace identity
- Narration segment
- Playback position
- Associated text
- Associated source page
- Relevant diagram context

Use the existing persistence architecture and ownership rules. Do not store private student learning data in an insecure or publicly accessible location.

### 3.7 Audio acceptance criteria

Do not mark the audio feature complete until these behaviours have been tested:

1. Upload an actual educational PDF.
2. Open its teaching workspace.
3. Generate a written explanation.
4. Start its spoken narration.
5. Confirm the displayed sentence corresponds to the spoken sentence.
6. Confirm the transcript highlight follows playback.
7. Confirm seeking updates the highlight correctly.
8. Pause and resume without losing synchronization.
9. Interrupt and ask a contextual question.
10. Receive a new written and spoken explanation.
11. Confirm the document and teaching context remain available.
12. Test playback speed changes.
13. Test microphone permission denied and unavailable cases.
14. Test a supported multilingual narration.
15. Confirm audio bookmarks persist where implemented.

A playing audio file and a visible transcript are not sufficient evidence of completion.

---

## 4. Priority two: correct the document and teaching workspace layout

This is another essential requirement. The student must see the original source and the AI's explanation at the same time. Do not make the student click a button or switch tabs to alternate between them.

### Required side-by-side arrangement

**Left: original uploaded document.** Display the actual uploaded PDF or document, preserving:

- Original text
- Original page structure
- Original figures and diagrams
- Original formatting as far as the viewer supports it
- Page navigation
- Zoom and scrolling where supported

The original source must remain available throughout the teaching experience.

**Right: AI teaching explanation.** This is not a generic chatbot conversation. It is a structured teaching board containing:

- Explanations
- Definitions
- Important terminology
- Formulas
- Examples
- Prerequisites
- Analogies
- Step-by-step reasoning
- Relevant diagrams
- Flashcards and key takeaways
- Source references

The student should be able to read the original passage on the left and its explanation on the right without switching views.

### 4.1 Synchronize the two sides

When the AI begins explaining a passage:

- The corresponding passage in the original document should be identifiable.
- The explanation should appear in the right-side teaching area.
- The relevant source page should be brought into focus where possible.
- The spoken narration should correspond to the explanation.
- The currently spoken explanation should be highlighted.

The student should always understand which part of the original document is being explained.

When the student scrolls or navigates the original document, preserve the teaching context. When the student selects a passage or asks about it, the AI should understand the selected context. When the AI moves to another topic, update the explanation and source reference.

### 4.2 Responsive layout

On desktop, both sides remain visible. The original source occupies the smaller portion, while the teaching area has enough room for detailed explanations and diagrams. The layout should be resizable and adapt to content. Do not force a permanent 50/50 split.

On smaller screens, use an appropriate responsive arrangement without losing the ability to return to either side or losing the active learning context.

### 4.3 Audio integration

The floating audio dock must work within this two-panel workspace. The student should be able to read the source on the left, follow the explanation on the right, hear the explanation, see the spoken text highlighted and see the relevant original passage brought into focus, all together. This is a connected teaching environment, not two unrelated panels.

---

## 5. Priority three: preserve and extend the spatial diagram feature

The application already contains an Interactive Diagram Explorer and spatial diagram functionality. Do not replace it with a new viewer. Do not remove the existing component-selection and connection functionality.

Inspect the existing diagram analysis API, explorer, connection rendering, component selection and spatial implementation before modifying anything.

### 5.1 Preserve the original diagram

When a document contains a diagram:

- Preserve the original diagram.
- Analyse the actual uploaded image or figure.
- Identify components, labels, positions and relationships where reliable.
- Identify arrows, connections, directions and pathways where supported.
- Use the existing diagram-analysis functionality where possible.

Do not generate an unrelated diagram and present it as the original. Do not invent labels, components or connections. If a component or connection cannot be confidently identified, show an uncertainty warning.

### 5.2 Spatial explanation and component interaction

On selecting a component:

- Highlight it.
- Display its explanation.
- Identify related components and connections where reliable.
- Allow a contextual question.
- Allow replaying the component's explanation.
- Preserve diagram context when opening the AI Tutor.

Retain the context-transfer-by-ID approach and ownership verification. Do not trust component descriptions supplied by the client when the server can retrieve the saved analysis.

### 5.3 Connect spatial diagrams to narration

This is especially important. When the AI explains a diagram through audio, the diagram must respond:

- Explaining a component highlights it.
- Explaining a connection highlights the connection.
- Describing a pathway displays it where the source supports it.
- Moving to the next component updates the highlight.

Spoken explanation, written explanation and diagram highlight must remain synchronized. Students must be able to pause, replay and ask about a component without losing the lesson context.

### 5.4 Interactive 3D

Retain and extend genuine interactive 3D experiences where supported. Students should be able to rotate, inspect or change the model state where the model supports it. Do not represent a static image as a 3D model. If a model or integration is unavailable, show an honest limitation and a clearly labelled alternative.

---

## 6. Priority four: interactive STEM labs

Do not remove the STEM Lab feature. Preserve the existing Explore functionality and extend it into genuine interactive learning experiences. Inspect the existing implementations before adding anything.

Retain existing demonstrations, including Ohm's Law circuit, Logic Gates, CPU Instruction Cycle and other implemented STEM demonstrations. The interactions must be real:

- **Ohm's Law:** change supported circuit variables and observe the results.
- **Logic Gates:** change inputs and see outputs.
- **CPU Instruction Cycle:** explore the stages and understand the flow.
- **Biological models:** where supported, inspect and interact with them.

The AI should be able to explain what happens while the student interacts. Connect explanations, narration and highlights to the actual state of the demonstration. Do not use fake controls, static illustrations presented as simulations or invented outputs.

---

## 7. Priority five: smart practice and assessment

Inspect and extend the existing quiz functionality. Do not duplicate it.

When a student finishes a lesson or document, offer practice grounded in the actual uploaded material. Implement:

- Five-question knowledge checks
- Other suitable quiz lengths
- Difficulty selection
- MCQs and appropriate additional question types
- Explanations for answers
- Correct-answer reveal when requested
- Attempt tracking
- Incorrect-answer tracking
- Retry
- Learning history persistence
- Connections to Smart Revision

Questions must be generated from the actual document and taught concepts. Do not invent content and imply that it came from the material.

After submission, explain why an answer is correct or incorrect. Connect incorrect answers to the relevant concept so students can revisit it. Use a supportive tone. A score must never be presented as a judgement of intelligence.

### Audio integration in practice

Where applicable, allow questions and explanations to be narrated through the shared audio system, with synchronized transcript. Do not create a separate audio implementation for quizzes.

---

## 8. Existing AI Tutor and Personal Learning Library

Both already exist. Do not rebuild them unnecessarily. Preserve their functionality, routes, data and integrations, and extend them only where needed.

### AI Tutor

Retain its functionality and give it access to relevant context:

- Current uploaded document
- Current teaching workspace
- Selected source passage
- Selected spatial diagram component
- Current lesson context
- Relevant practice question

Students should not have to explain which document or diagram they mean when that context is available.

### Personal Learning Library

Preserve the Library, Quick Notes and learning history. Connect new activity to the existing persistence system. Avoid duplicate note systems, archives or unnecessary database structures. Allow explanations, diagrams, audio bookmarks and learning material to be saved through the existing Library.

---

## 9. Shared architecture: one connected learning experience

Do not implement features as disconnected demonstrations. Extend the existing architecture with a reusable synchronization and learning-context system connecting:

1. Uploaded source document
2. Document page and passage
3. AI teaching explanation
4. Spoken narration
5. Audio playback position
6. Transcript highlight
7. Spatial diagram component
8. Diagram connection or pathway
9. Interactive STEM demonstration state
10. Quiz question and explanation
11. Saved learning context

Use stable identifiers for narration segments, teaching-board content, document references and diagram components. The same context should be available across the workspace, audio dock, diagram explorer, AI Tutor and practice. Avoid separate synchronization logic in every component.

---

## 10. Security, data and integration requirements

Preserve the existing Supabase authentication and database architecture and follow the ownership and Row Level Security policies. Ensure that:

- Students can only access their own private documents and learning records.
- Document and diagram access is verified on the server.
- AI API keys remain server-side.
- Client-supplied identifiers and data are validated.
- Audio and learning bookmarks are associated with the correct student.
- New persistent records follow the existing ownership model.

Do not expose private student data. Do not add dependencies unless necessary. Do not replace integrations simply because another provider is mentioned in the reference documents. If a service is missing or needs credentials, identify it and provide an honest setup state. Do not simulate a successful AI, TTS, STT, OCR or diagram-analysis response.

---

## 11. Implementation order

### Stage 1: audit and preservation
- Inspect the project and map features and integrations.
- Identify what works, what is missing and what is incomplete.
- Establish the visual identity as the design constraint.
- Preserve working functionality.

### Stage 2: audio-first document learning
- Complete the audio dock.
- Implement real narration and transcript synchronization.
- Integrate audio with document teaching.
- Implement pause, resume, interruption and follow-up questions.
- Connect audio to the two-panel workspace.

This stage has the highest priority.

### Stage 3: two-panel workspace and spatial diagrams
- Original document on the left, AI explanation on the right.
- Synchronize source passages and explanations.
- Preserve and extend the Interactive Diagram Explorer.
- Connect diagram highlighting to narration.

### Stage 4: interactive STEM labs
- Preserve existing demonstrations and extend real interactions.
- Connect AI explanations and audio to them.

### Stage 5: smart practice and assessment
- Extend the quiz system and ground questions in uploaded material.
- Persist attempts and incorrect answers.
- Connect missed concepts to Smart Revision.

### Stage 6: integration and regression testing
- Test the complete student journey and connected features.
- Ensure existing functionality has not broken.
- Verify the visual identity remains intact.

This sequence is not permission to omit later stages. All listed features are part of the integration.

---

## 12. Testing and acceptance criteria

Test actual workflows, not only whether pages render. At minimum, test this journey:

1. Open the application.
2. Upload a real educational PDF.
3. Process the document.
4. Open its learning workspace.
5. Confirm the original document appears on the left.
6. Confirm the AI explanation appears on the right at the same time.
7. Start audio narration.
8. Confirm the current spoken text is displayed.
9. Confirm the transcript follows the actual audio position.
10. Confirm the source passage is brought into focus where possible.
11. Pause, resume, rewind and seek.
12. Interrupt narration and ask a question.
13. Confirm the AI responds using the current document context.
14. Open a diagram from the document.
15. Select a component and view its explanation.
16. Confirm diagram highlighting responds to narration.
17. Open an existing STEM demonstration and test its controls.
18. Finish a lesson and generate a grounded quiz.
19. Submit answers and review incorrect ones.
20. Confirm activity and saved content persist.

Also test:

- Responsive layouts
- Keyboard accessibility
- Microphone permission denial
- Audio autoplay restrictions
- Unavailable AI or speech services
- Failed audio generation
- Interrupted network requests
- Session persistence
- User data ownership
- Existing authentication and Library functionality

Do not mark a feature complete simply because its UI exists.

---

## 13. Final instructions

These rules are mandatory:

- Modify the original project.
- Preserve its visual identity exactly.
- Do not import the other project's bitmap or dot-matrix aesthetic.
- Do not redesign the application.
- Do not remove the existing STEM Labs.
- Do not rebuild the Library or AI Tutor unnecessarily.
- Do not replace the Spatial Diagram Explorer.
- Do not create duplicate systems.
- Do not simplify the audio requirements into ordinary text-to-speech.
- Do not omit real transcript and playback synchronization.
- Do not make the student switch screens to see the document and its explanation.
- Do not fabricate AI functionality or test results.
- Do not leave buttons that do nothing.

The audio-first teaching experience is the highest priority. The side-by-side workspace is also essential. The existing spatial diagram functionality must be preserved and connected to narration.

After implementation, report:

1. Features already present
2. Features extended
3. Features newly implemented
4. Exact files and routes modified
5. Database changes, if any
6. Integrations and credentials required
7. Tests actually performed and their results
8. Remaining incomplete or blocked functionality

Do not claim that something works unless you have verified it.

The goal is to evolve the original ArthAI application into the connected learning experience described here, while keeping its original visual identity intact.
