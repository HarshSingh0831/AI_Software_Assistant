import os
import json


def load_vscode_docs():

    # Get main project directory
    BASE_DIR = os.path.dirname(
        os.path.dirname(
            os.path.abspath(__file__)
        )
    )

    # knowledge_base/vscode path
    folder_path = os.path.join(
        BASE_DIR,
        "knowledge_base",
        "vscode"
    )

    documents = []

    for file in os.listdir(folder_path):

        if file.endswith(".json"):

            file_path = os.path.join(
                folder_path,
                file
            )

            with open(
                file_path,
                "r",
                encoding="utf-8"
            ) as f:

                data = json.load(f)

                text = f"""

Feature Name:
{data['feature_name']}

Category:
{data['category']}

Description:
{data['description']}

Purpose:
{data['purpose']}

How To Use:
{data['how_to_use']}

Related Features:
{data['related_features']}

Keywords:
{data['keywords']}

"""

                documents.append(text)


    return documents



if __name__ == "__main__":

    docs = load_vscode_docs()

    print(
        "Total Documents:",
        len(docs)
    )

    print(
        docs[0]
    )