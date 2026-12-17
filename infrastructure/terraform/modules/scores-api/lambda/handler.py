"""Glow Maze scores API.

GET  /scores  -> {"top": [...], "best": 1200}
POST /scores  <- {"nickname": "Esther", "score": 1200, "level": 2}
              -> {"best": 1200, "saved": true}

API Gateway has already checked the Cognito token. The player is always the
"sub" inside that token, never a value sent in the request.
"""

import base64
import json
import os
import re
import unicodedata
from datetime import datetime, timezone

import boto3
from botocore.exceptions import ClientError

BOARD = "all"
TOP_SIZE = 10

# 3 to 16 letters, numbers, spaces, "_" or "-", starting and ending with a letter, number or "_".
NICKNAME = re.compile(r"\w[\w \-]{1,14}\w")

# Most points one level can give (see the rules in website/js/game.js):
# 194 orbs x 10 + 4 lanterns x 50 + 4 lanterns x (200 + 400 + 800 + 1600).
MAX_POINTS_PER_LEVEL = 14140
MAX_LEVEL = 1000

table = boto3.resource("dynamodb").Table(os.environ["TABLE_NAME"])


def handler(event, context):
    user_id = event["requestContext"]["authorizer"]["jwt"]["claims"]["sub"]

    if event["routeKey"] == "GET /scores":
        return respond(200, list_scores(user_id))

    try:
        game = parse_game(event)
    except ValueError as error:
        return respond(400, {"error": str(error)})
    return respond(200, save_score(user_id, **game))


def parse_game(event):
    """Return the validated game, or raise ValueError with a message for the player."""
    body = event.get("body") or ""
    try:
        if event.get("isBase64Encoded"):
            body = base64.b64decode(body).decode()
        data = json.loads(body)
    except ValueError:
        raise ValueError("The request is not valid JSON") from None
    if not isinstance(data, dict):
        raise ValueError("The request must be a JSON object")

    nickname = data.get("nickname")
    if not isinstance(nickname, str):
        raise ValueError("Nickname is missing")
    nickname = " ".join(unicodedata.normalize("NFC", nickname).split())
    if not NICKNAME.fullmatch(nickname):
        raise ValueError("Nickname must have 3 to 16 letters, numbers, spaces, _ or -")

    score, level = data.get("score"), data.get("level")
    # type() instead of isinstance(): True is also an int in Python.
    if type(score) is not int or type(level) is not int:
        raise ValueError("Score and level must be whole numbers")
    if not 1 <= level <= MAX_LEVEL or score % 10 or not 0 < score <= level * MAX_POINTS_PER_LEVEL:
        raise ValueError("This score is not possible")

    return {"nickname": nickname, "score": score, "level": level}


def save_score(user_id, nickname, score, level):
    """Save the game only if it beats the player's best. The nickname is always updated."""
    key = {"userId": user_id}
    try:
        table.update_item(
            Key=key,
            UpdateExpression="SET #nickname = :nickname, #score = :score, #level = :level, "
            "#board = :board, #updatedAt = :now",
            ConditionExpression="attribute_not_exists(#score) OR #score < :score",
            ExpressionAttributeNames={
                "#nickname": "nickname",
                "#score": "score",
                "#level": "level",
                "#board": "board",
                "#updatedAt": "updatedAt",
            },
            ExpressionAttributeValues={
                ":nickname": nickname,
                ":score": score,
                ":level": level,
                ":board": BOARD,
                ":now": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            },
        )
        return {"best": score, "saved": True}
    except ClientError as error:
        if error.response["Error"]["Code"] != "ConditionalCheckFailedException":
            raise

    item = table.update_item(
        Key=key,
        UpdateExpression="SET #nickname = :nickname",
        ExpressionAttributeNames={"#nickname": "nickname"},
        ExpressionAttributeValues={":nickname": nickname},
        ReturnValues="ALL_NEW",
    )["Attributes"]
    return {"best": int(item["score"]), "saved": False}


def list_scores(user_id):
    items = table.query(
        IndexName=os.environ["INDEX_NAME"],
        KeyConditionExpression="#board = :board",
        ExpressionAttributeNames={"#board": "board"},
        ExpressionAttributeValues={":board": BOARD},
        ScanIndexForward=False,  # highest first
        Limit=TOP_SIZE,
    )["Items"]
    own = table.get_item(Key={"userId": user_id}).get("Item")

    return {
        # User IDs stay private: the game only learns which row is the player's own.
        "top": [
            {
                "nickname": item["nickname"],
                "score": int(item["score"]),
                "level": int(item["level"]),
                "you": item["userId"] == user_id,
            }
            for item in items
        ],
        "best": int(own["score"]) if own else 0,
    }


def respond(status, body):
    return {
        "statusCode": status,
        "headers": {"content-type": "application/json", "cache-control": "no-store"},
        "body": json.dumps(body, ensure_ascii=False),
    }
