#!/usr/bin/env python3
"""
Batch Generator for Faceless Shorts
Generates multiple content batches for YouTube Shorts creation
"""

import json
import os
from datetime import datetime
from typing import List, Dict, Any

# Batch topics for kids' moral stories (compatible with NatkhatToons-n5)
TOPICS = [
    {
        "title": "What happens if you never share your toys?",
        "description": "A Deep Dive 3D style explainer about sharing and friendship",
        "style": "deep-dive",
        "moral": "Sharing makes friendships stronger",
        "duration": 45,
        "hooks": [
            "What happens if you NEVER share your toys?",
            "Would you lose ALL your friends?",
            "The secret power of sharing is shocking"
        ]
    },
    {
        "title": "How did one bakery change London forever?",
        "description": "A Paper Atlas style history story about the Great Fire",
        "style": "paper-atlas",
        "moral": "Small mistakes can have big consequences",
        "duration": 60,
        "hooks": [
            "How one bakery BURNED DOWN LONDON",
            "The story starts with a single loaf...",
            "London's biggest disaster came from bread"
        ]
    },
    {
        "title": "What if the power went out for 3 days?",
        "description": "A Stick Story survival guide for kids",
        "style": "stick-story",
        "moral": "Being prepared helps you stay safe",
        "duration": 30,
        "hooks": [
            "What if the POWER GOES OUT for 3 DAYS?",
            "You won't believe what happens next...",
            "Survival secrets when the lights go out"
        ]
    },
    {
        "title": "The girl who was mailed to grandma",
        "description": "A Tall Tale 3D funny true story",
        "style": "tall-tale",
        "moral": "Family adventures can be unexpected",
        "duration": 50,
        "hooks": [
            "Grandma got MAILED in the mail!",
            "This true story will amaze you",
            "The weirdest delivery ever happened"
        ]
    },
    {
        "title": "What happens if you swallow a gum?",
        "description": "An Inside Out style x-ray explainer",
        "style": "inside-out",
        "moral": "Sometimes our bodies surprise us",
        "duration": 40,
        "hooks": [
            "What happens if you SWALLOW gum?",
            "Your stomach does something SHOCKING",
            "The truth about chewing gum digestion"
        ]
    },
    {
        "title": "The mysterious man who jumped from a plane",
        "description": "A Night File 3D unsolved mystery",
        "style": "night-file",
        "moral": "Some questions don't have easy answers",
        "duration": 55,
        "hooks": [
            "The MAN WHO JUMPED FROM A PLANE",
            "D.B. Cooper's secret is uncovered",
            "The wildest mystery in aviation history"
        ]
    },
    {
        "title": "How ants colonize the world",
        "description": "A Deep Dive 3D science explainer",
        "style": "deep-dive",
        "moral": "Small creatures can achieve big things",
        "duration": 45,
        "hooks": [
            "How ANTS RULE THE WORLD",
            "Their colonization strategy is genius",
            "The insect empire you never knew existed"
        ]
    },
    {
        "title": "What if volcanoes stopped erupting?",
        "description": "A Deep Dive 3D what-if scenario",
        "style": "deep-dive",
        "moral": "Sometimes danger shapes our world",
        "duration": 40,
        "hooks": [
            "What if VOLCANOES STOPPED erupting?",
            "Earth would change in 3 shocking ways",
            "The surprising role of volcanoes"
        ]
    }
]

def generate_batch(batch_id: str, count: int = 10, platform: str = "youtube") -> Dict[str, Any]:
    """Generate a batch of video content"""

    selected_topics = TOPICS[:count] if count <= len(TOPICS) else TOPICS

    batch = {
        "batch_id": batch_id,
        "generated_at": datetime.now().isoformat(),
        "platform": platform,
        "count": len(selected_topics),
        "topics": selected_topics,
        "output_format": "script.json + media assets",
        "next_steps": [
            "Run faceless-shorts skill with topic title",
            "Generate voiceovers with Kokoro voice",
            "Create word-synced captions with Whisper",
            "Render MP4 using headless Chrome + ffmpeg"
        ]
    }

    return batch

def save_batch(batch: Dict[str, Any], output_dir: str = "./content_batches") -> str:
    """Save batch to file"""

    os.makedirs(output_dir, exist_ok=True)

    filename = f"batch_{batch['batch_id']}.json"
    filepath = os.path.join(output_dir, filename)

    with open(filepath, 'w') as f:
        json.dump(batch, f, indent=2)

    return filepath

def main():
    """Generate content batches"""

    # Generate 5 batches of 10 topics each
    for i in range(1, 6):
        batch_id = f"batch_{datetime.now().strftime('%Y%m%d')}_{i}"
        batch = generate_batch(batch_id, count=8, platform="youtube")
        filepath = save_batch(batch, "D:/monetization-dashboard/content_batches")
        print(f"Generated: {filepath}")

    print(f"\nTotal batches created: 5")
    print(f"Total topics: {len(TOPICS) * 5}")
    print(f"Location: D:/monetization-dashboard/content_batches/")

if __name__ == "__main__":
    main()