from django.db import migrations


SEQUENCE_NAME = "contracts_contract_number_seq"


def create_contract_number_sequence(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return

    with schema_editor.connection.cursor() as cursor:
        cursor.execute(
            f"""
            CREATE SEQUENCE IF NOT EXISTS {SEQUENCE_NAME}
            START WITH 1
            INCREMENT BY 1
            """
        )
        cursor.execute(
            f"""
            SELECT setval(
                '{SEQUENCE_NAME}',
                GREATEST(
                    COALESCE(
                        (
                            SELECT MAX(
                                CAST(SUBSTRING(contract_number FROM 5) AS BIGINT)
                            )
                            FROM contracts_contract
                            WHERE contract_number ~ '^CON-[0-9]+$'
                        ),
                        0
                    ) + 1,
                    1
                ),
                false
            )
            """
        )


def drop_contract_number_sequence(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return

    with schema_editor.connection.cursor() as cursor:
        cursor.execute(f"DROP SEQUENCE IF EXISTS {SEQUENCE_NAME}")


class Migration(migrations.Migration):
    dependencies = [
        ("contracts", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(
            create_contract_number_sequence,
            reverse_code=drop_contract_number_sequence,
        ),
    ]
