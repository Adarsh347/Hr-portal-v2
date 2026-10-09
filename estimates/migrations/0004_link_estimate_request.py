from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("estimates", "0003_estimatenumbercounter"),
    ]

    operations = [
        migrations.AddField(
            model_name="estimate",
            name="source_request",
            field=models.OneToOneField(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="generated_estimate",
                to="estimates.estimaterequest",
            ),
        ),
    ]
