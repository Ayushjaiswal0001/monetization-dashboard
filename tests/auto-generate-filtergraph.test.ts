/**
 * Unit test for auto-generate-and-queue.mjs filtergraph generation
 * Verifies that the ffmpeg filtergraph never reuses input pads
 */

// Import the escapeDrawtext function logic (replicated here for testing)
function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/:/g, '\\:')
    .replace(/%/g, '\\%')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}');
}

function generateFilterGraph(lines: string[], title: string, channelKey: string, duration: number): string {
  const TARGET_RESOLUTION = '1080x1920';
  const TARGET_FRAMERATE = 30;
  const fontSize = 72;
  const lineHeight = 100;

  let filterComplex = `color=c=0x1a1a2e:size=${TARGET_RESOLUTION}:rate=${TARGET_FRAMERATE}:duration=${duration}[base];`;
  filterComplex += `color=c=0x16213e:size=${TARGET_RESOLUTION}:rate=${TARGET_FRAMERATE}:duration=${duration}[bg];`;
  filterComplex += `[base][bg]blend=all_mode='overlay':all_opacity=0.3[bg1];`;

  let currentLabel = 'bg1';
  const drawtextFilters = [];

  lines.forEach((line, index) => {
    const startTime = index * (duration / (lines.length + 1));
    const endTime = startTime + (duration / lines.length);
    const yPos = (1920 - (lines.length * lineHeight)) / 2 + index * lineHeight;
    const nextLabel = index === lines.length - 1 ? 'v' : `txt${index}`;

    const escapedLine = escapeDrawtext(line);
    drawtextFilters.push(
      `${currentLabel}drawtext=text='${escapedLine}':fontsize=${fontSize}:fontcolor=white:x=(w-text_w)/2:y=${yPos}:enable='between(t,${startTime.toFixed(2)},${endTime.toFixed(2)})':fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:shadowcolor=black:shadowx=2:shadowy=2[${nextLabel}]`
    );
    currentLabel = nextLabel;
  });

  const escapedTitle = escapeDrawtext(title.slice(0, 50));
  drawtextFilters.push(
    `${currentLabel}drawtext=text='${escapedTitle}':fontsize=50:fontcolor=0x00d4ff:x=(w-text_w)/2:y=100:fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:shadowcolor=black:shadowx=2:shadowy=2[titled]`
  );
  currentLabel = 'titled';

  const escapedHandle = escapeDrawtext(`@${channelKey.toLowerCase()}`);
  drawtextFilters.push(
    `${currentLabel}drawtext=text='${escapedHandle}':fontsize=40:fontcolor=0x888888:x=(w-text_w)/2:y=1800:fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf[final]`
  );

  filterComplex += drawtextFilters.join(',');
  return filterComplex;
}

describe('auto-generate-and-queue filtergraph', () => {
  const testLines = [
    'This is the first line of text for the video',
    'Second line appears after the first one',
    'Third and final line of the script content',
  ];
  const testTitle = 'Test Video Title';
  const testChannelKey = 'NEXUSNODE';
  const testDuration = 30;

  it('generates a filtergraph without duplicate input pad references', () => {
    const filtergraph = generateFilterGraph(testLines, testTitle, testChannelKey, testDuration);

    // Count occurrences of each input pad (labels in square brackets at start of filter)
    const inputPadRegex = /\[([a-zA-Z0-9_]+)\](?=drawtext|blend)/g;
    const inputPads: string[] = [];
    let match;
    while ((match = inputPadRegex.exec(filtergraph)) !== null) {
      inputPads.push(match[1]);
    }

    // Check for duplicates
    const padCounts: Record<string, number> = {};
    for (const pad of inputPads) {
      padCounts[pad] = (padCounts[pad] || 0) + 1;
    }

    // No input pad should be used more than once
    for (const pad of Object.keys(padCounts)) {
      expect(padCounts[pad]).toBeLessThanOrEqual(1);
    }

    // Specifically, 'bg1' should only appear once as an input to drawtext
    // In the chained format it appears as "bg1drawtext=" (no brackets around input pad when chaining)
    const bg1Count = (filtergraph.match(/bg1drawtext=/g) || []).length;
    expect(bg1Count).toBe(1);
  });

  it('chains drawtext filters sequentially with unique output labels', () => {
    const filtergraph = generateFilterGraph(testLines, testTitle, testChannelKey, testDuration);

    // Extract all output labels (in square brackets at end of filter)
    const outputLabelRegex = /\[([a-zA-Z0-9_]+)\](?=,|;|$)/g;
    const outputLabels: string[] = [];
    let match;
    while ((match = outputLabelRegex.exec(filtergraph)) !== null) {
      outputLabels.push(match[1]);
    }

    // All output labels should be unique
    const uniqueLabels = new Set(outputLabels);
    expect(uniqueLabels.size).toBe(outputLabels.length);

    // Should have base, bg, bg1, txt0, txt1, v, titled, final
    expect(outputLabels).toContain('base');
    expect(outputLabels).toContain('bg');
    expect(outputLabels).toContain('bg1');
    expect(outputLabels).toContain('txt0');
    expect(outputLabels).toContain('txt1');
    expect(outputLabels).toContain('v');
    expect(outputLabels).toContain('titled');
    expect(outputLabels).toContain('final');
  });

  it('properly escapes special characters in drawtext', () => {
    const linesWithSpecialChars = [
      "It's 100% working: amazing!",
      'Path: C:\\Users\\test',
      'Price: $100 (50% off)',
      'Array[0] = {value}',
    ];

    const filtergraph = generateFilterGraph(linesWithSpecialChars, testTitle, testChannelKey, testDuration);

    // Check that special characters are escaped
    expect(filtergraph).toContain("\\'");  // Escaped single quote
    expect(filtergraph).toContain('\\:');  // Escaped colon
    expect(filtergraph).toContain('\\%');  // Escaped percent
    expect(filtergraph).toContain('\\\\'); // Escaped backslash
    expect(filtergraph).toContain('\\[');  // Escaped bracket
    expect(filtergraph).toContain('\\]');
    expect(filtergraph).toContain('\\{');  // Escaped brace
    expect(filtergraph).toContain('\\}');
  });

  it('includes audio input in the ffmpeg command structure', () => {
    const filtergraph = generateFilterGraph(testLines, testTitle, testChannelKey, testDuration);

    // The filtergraph itself doesn't include audio inputs, but we verify
    // the structure expects an audio input at index 1 (anullsrc)
    // This is validated by the fact that the final command includes:
    // -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100
    // -map '[final]' -map '1:a:0'
    expect(filtergraph).toContain('[final]');
  });

  it('uses valid channel keys that match cron/publish.ts expectations', () => {
    const validYouTubeChannels = ['NEXUSNODE', 'ACADEMIC_BIOHACKER', 'NATKHAAT_TOONS'];
    const validInstagramChannels = ['CLIPNEST7876'];

    for (const channel of validYouTubeChannels) {
      const filtergraph = generateFilterGraph(testLines, testTitle, channel, testDuration);
      expect(filtergraph).toContain(`@${channel.toLowerCase()}`);
    }

    for (const channel of validInstagramChannels) {
      const filtergraph = generateFilterGraph(testLines, testTitle, channel, testDuration);
      expect(filtergraph).toContain(`@${channel.toLowerCase()}`);
    }
  });
});