#!/usr/bin/env python3
"""
Content Batch Generator for YouTube Shorts & Instagram Reels
Uses TikTok/YouTube hook formulas and faceless animation styles
"""

import json
from datetime import datetime, timedelta
import random

# Content themes for kids/moral stories
THEMES = [
    {
        "topic": "What happens if you never brush your teeth?",
        "style": "Paper Atlas",
        "hook_formulas": [
            "The Statistic",
            "The Steal",
            "Contrarian Flip",
            "The Reveal",
            "Someone Else's Result"
        ],
        "hashtags": ["#kids #education #science #fact #shorts"],
        "duration": "30s",
        "platform": "youtube"
    },
    {
        "topic": "5 shocking facts about bee stings",
        "style": "Deep Dive 3D",
        "hook_formulas": [
            "The Statistic",
            "The Reveal",
            "The Superlative",
            "Nobody Tells You",
            "How It Started vs How It's Going"
        ],
        "hashtags": ["#bees #insects #science #education #viral"],
        "duration": "45s",
        "platform": "tiktok"
    },
    {
        "topic": "This kid saved the entire neighborhood water supply",
        "style": "Tall Tale 3D",
        "hook_formulas": [
            "The Superlative",
            "How It Started vs How It's Going",
            "The Statistic",
            "Someone Else's Result",
            "The Reveal"
        ],
        "hashtags": ["#true story #kids #hero #inspiring #shorts"],
        "duration": "60s",
        "platform": "instagram"
    },
    {
        "topic": "Why you should never eat ice cream on Tuesday",
        "style": "Inside Out",
        "hook_formulas": [
            "The Steal",
            "Contrarian Flip",
            "The Statistic",
            "X vs Y",
            "How It Started vs How It's Going"
        ],
        "hashtags": ["#fun fact #curious #education #kidslearning #shorts"],
        "duration": "25s",
        "platform": "youtube"
    },
    {
        "topic": "The one mistake that cost a factory $50,000",
        "style": "Stick Story",
        "hook_formulas": [
            "X vs Y",
            "The Steal",
            "Contrarian Flip",
            "The Reveal",
            "How It Started vs How It's Going"
        ],
        "hashtags": ["#lessonlearned #business #fact #real #story"],
        "duration": "40s",
        "platform": "instagram"
    }
]

def generate_content_batch(batch_size=5):
    """Generate a batch of content ideas with optimized hooks"""

    batch = []
    start_date = datetime.now()

    for i in range(min(batch_size, len(THEMES))):
        theme = THEMES[i]
        best_hooks = []

        for formula in theme["hook_formulas"][:3]:
            best_hooks.append({
                "formula": formula,
                "text": generate_hook(theme["topic"], formula),
                "score": round(random.uniform(75, 95), 1)
            })

        # Sort by score descending
        best_hooks.sort(key=lambda x: x["score"], reverse=True)

        content_item = {
            "id": f"content-{datetime.now().strftime('%Y%m%d')}-{i+1}",
            "topic": theme["topic"],
            "style": theme["style"],
            "platform": theme["platform"],
            "hashtag_set": theme["hashtags"],
            "duration": theme["duration"],
            "scheduled_date": (start_date + timedelta(days=i)).strftime("%Y-%m-%d"),
            "hooks": best_hooks[:2],  # Top 2 hooks
            "script_outline": generate_script_outline(theme["topic"]),
            "cTA": generate_cta()
        }
        batch.append(content_item)

    return batch

def generate_hook(topic, formula):
    """Generate hook text based on formula"""
    hook_templates = {
        "The Statistic": f"{random.randint(3,9)} shocking statistics about {topic.split('?')[0].split(' ')[-1]}",
        "The Steal": f"How I made {topic.split('?')[0].split(' ')[0]} go viral with one simple trick",
        "Contrarian Flip": f"The OPPOSITE of what they taught you about {topic.split('?')[0].split(' ')[0]}",
        "The Reveal": f"What NO ONE tells you about {topic.split('?')[0].split(' ')[0]}",
        "Someone Else's Result": f"{topic.split('?')[0].split(' ')[0]} went from 0 to {random.randint(10000, 100000)} in just 30 days",
        "The Superlative": f"This {topic.split('?')[0].split(' ')[0]} fact will blow your mind",
        "X vs Y": f"Kids think {topic.split('?')[0].split(' ')[0]} is easy - here's why they're wrong",
        "How It Started vs How It's Going": f"From this... to THIS (about {topic.split('?')[0].split(' ')[0]})",
        "Nobody Tells You": f"Nobody tells kids about {topic.split('?')[0].split(' ')[0]}, but you need to know"
    }
    return hook_templates.get(formula, f"{topic} - you won't believe what happens next!")

def generate_script_outline(topic):
    """Generate script outline for faceless animation"""
    return {
        "hook": generate_hook(topic, "The Statistic"),
        "setup": f"Introduce {topic.split('?')[0]} with a quick visual proof",
        "body": "3 key facts with simple animations",
        "payoff": f"Reveal the most surprising fact about {topic.split('?')[0].split(' ')[0]}",
        "close": "One-line summary that loops back to the hook"
    }

def generate_cta():
    """Generate a clear CTA"""
    ctas = [
        "Comment below if you learned something new!",
        "Save this for later!",
        "Tag a friend who needs to see this!",
        "Follow for more daily facts!"
    ]
    return random.choice(ctas)

if __name__ == "__main__":
    batch = generate_content_batch(5)
    print(json.dumps(batch, indent=2))