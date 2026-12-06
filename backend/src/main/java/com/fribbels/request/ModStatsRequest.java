package com.fribbels.request;

import com.fribbels.enums.StatType;
import com.fribbels.model.Request;
import lombok.Builder;
import lombok.Getter;
import lombok.Setter;
import lombok.ToString;

import java.util.List;

@Setter
@Getter
@Builder
@ToString
public class ModStatsRequest extends Request {

    private String modGrade;
    private String keepStatOptions;
    private Boolean skipSpeedConversion;
    private Boolean skipCritAndCdWhenBoth;
    private Boolean skipAtkPercentToFlat;
    private Boolean skipHpPercentToFlat;
    private Boolean skipDefPercentToFlat;
    private Float rollQuality;
    private Integer limitRolls;
    private List<StatType> keepStats;
    private List<StatType> ignoreStats;
    private List<StatType> replaceableStats;
    private String heroId;
}
